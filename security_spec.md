# Security Specification — The Bouquet Studio 30

## 1. Data Invariants
1. **Default Deny**: Any unspecified Firestore path is strictly denied for both reads and writes.
2. **RBAC & Active Admin Enforcement**: Only authenticated users with `email_verified == true` who have an active (`/admins/{uid}.active == true`) record in `/admins/{uid}` with an allowed role (`owner`, `store_manager`, `order_manager`, `product_manager`, `admin`) or match the bootstrapped studio owner email (`sk8041017@gmail.com`) can administer the studio. Disabled admins lose access immediately. Role & permission changes (`/admins/{uid}`) are restricted strictly to `owner`.
3. **Catalog Integrity**: Published products (`/products/{productId}`) are readable publicly, unpublished drafts are readable only by active verified admins, and product/category writes are restricted to `owner`, `store_manager`, and `product_manager`.
4. **PII & Owner Profile Isolation**: Customer orders (`/orders/{orderId}`), custom requests (`/customRequests/{requestId}`), contact messages (`/contactMessages/{messageId}`), and private owner profiles (`/ownerProfiles/{uid}`) cannot be listed or read by unauthenticated visitors or unauthorized accounts. Public order tracking reads ONLY non-PII `/orderTracking/{orderNumber}` via exact document `get`.
5. **No Payment Simulation**: Customers can only create orders with initial `status == "Order Received"` and `paymentStatus in ["Pending Verification", "Awaiting Payment"]`. Customers cannot forge `"Verified"` payments or mutate orders after creation.
6. **Immutable Security Audit Trail**: `/auditLogs/{logId}` accepts validated creates from active verified administrators (`actorUid == request.auth.uid` and `createdAt == request.time`), can only be read by active verified administrators, and strictly forbids `update` and `delete`.
7. **Temporal & Structural Integrity**: Document IDs match `^[a-zA-Z0-9_\-]+$` with length <= 128; all strings and arrays have bounded sizes; `createdAt == request.time` and `updatedAt == request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Ghost Field Injection on Product Create**: Admin creates product with extra key `isAdminOverride: true`.
2. **Unauthorized Product Price Tampering**: Non-admin or `order_manager` user updates `/products/BQ001` `price` to `1`.
3. **Unpublished Product Leak**: Public visitor tries to `get` a product where `published == false`.
4. **Self-Assigned Admin Privilege Escalation**: Authenticated customer or non-owner manager attempts `create`/`update` on `/admins/{uid}` with `role: "owner"`.
5. **Unverified Email Admin Spoof**: Token with admin email but `email_verified == false` tries to list `/orders`.
6. **Disabled Admin Access Attempt**: Admin with `/admins/{uid}.active == false` attempts to update `/products/BQ001` or read `/orders`.
7. **Order List Scraping**: Non-admin user tries to `list` `/orders` without ownership filter.
8. **Fake Payment Verification on Order Create**: Customer creates `/orders/{id}` with `paymentStatus: "Verified"` or `status: "Delivered"`.
9. **Oversized ID Poisoning**: Attacker creates `/orders/{1500-char-junk-id}`.
10. **Unbounded Array DoS on Order Items**: Customer submits an order with 100 items exceeding max array size (30).
11. **Public Scraping of Order Tracking**: Attacker attempts `list` on `/orderTracking` to enumerate all order numbers.
12. **Audit Log Tampering / Forgery**: Attacker or disgruntled manager tries to `update` or `delete` an `/auditLogs/{logId}` entry, or spoof `actorUid`.
