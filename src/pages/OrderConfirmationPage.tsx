import { Link, useLocation } from 'react-router-dom';
import { Check, Package } from 'lucide-react';
import { OrderRecord } from '../types/store';
import { formatINR } from '../utils/commerce';

export function OrderConfirmationPage() {
  const location = useLocation();
  const order = (location.state as { order?: OrderRecord } | null)?.order;

  if (!order) {
    return (
      <div className="paper-grain min-h-screen py-20 text-center">
        <div className="mx-auto max-w-xl px-5">
          <Package className="mx-auto h-10 w-10 text-[#D88CA0]" />
          <h1 className="mt-4 font-editorial text-4xl font-semibold text-[#512D3B]">
            Looking for an existing order?
          </h1>
          <p className="mt-3 text-sm text-[#512D3B]/75">
            Enter your order number on our Order Tracking page to view live studio status.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/track-order"
              className="rounded-full bg-[#C2185B] px-6 py-3 text-sm font-medium text-white hover:bg-[#a6144d]"
            >
              Track Order
            </Link>
            <Link
              to="/shop"
              className="rounded-full border border-[#D88CA0]/50 px-6 py-3 text-sm font-medium text-[#512D3B]"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="paper-grain min-h-screen py-14 lg:py-20">
      <div className="mx-auto max-w-2xl px-5">
        <div className="rounded-[2.25rem] border border-[#D88CA0]/35 bg-white p-8 shadow-sm sm:p-12">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FCE4EC] text-[#C2185B]">
            <Check className="h-7 w-7" />
          </div>

          <div className="mt-5 text-center">
            <p className="font-script text-3xl text-[#C2185B]">Order request logged</p>
            <h1 className="mt-2 font-editorial text-4xl font-semibold text-[#512D3B]">
              Order {order.orderNumber} — {order.paymentStatus}
            </h1>
            <p className="mt-3 text-sm text-[#512D3B]/75">
              Your order request and personalization preferences have been recorded. Payment is not collected online yet—our studio team will share manual UPI / transfer details and confirm crafting via your contact details.
            </p>
          </div>

          <div className="mt-8 space-y-2.5 rounded-2xl border border-[#D88CA0]/20 bg-[#FFF9FB] p-6 text-sm">
            <div className="flex justify-between">
              <span className="text-[#512D3B]/65">Order Number</span>
              <span className="font-semibold text-[#512D3B] tabular-nums">{order.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#512D3B]/65">Recipient</span>
              <span className="text-[#512D3B]">{order.customerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#512D3B]/65">Delivery Destination</span>
              <span className="text-[#512D3B]">
                {order.city}, {order.state} — {order.pincode}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#512D3B]/65">Payment Method</span>
              <span className="text-[#512D3B]">{order.paymentMethod}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#512D3B]/65">Payment Status</span>
              <span className="font-medium text-[#C2185B]">{order.paymentStatus}</span>
            </div>
            {order.items.length > 0 && (
              <div className="border-t border-[#FCE4EC] pt-3">
                <p className="text-xs font-medium text-[#512D3B]/70">Logged Items</p>
                <ul className="mt-1.5 space-y-1 text-xs text-[#512D3B]">
                  {order.items.map((item, idx) => (
                    <li key={`${item.productId}-${idx}`}>
                      <span>
                        {item.quantity} × {item.name} ({formatINR(item.price * item.quantity)})
                      </span>
                      {item.customNote && (
                        <span className="block italic text-[#C2185B]">{item.customNote}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex justify-between border-t border-[#FCE4EC] pt-3 text-base font-semibold text-[#512D3B]">
              <span>Order Total</span>
              <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              to={`/track-order?order=${encodeURIComponent(order.orderNumber)}`}
              className="rounded-full bg-[#C2185B] px-6 py-3 text-sm font-medium text-white hover:bg-[#a6144d]"
            >
              Track This Order
            </Link>
            <Link
              to="/shop"
              className="rounded-full border border-[#D88CA0]/50 px-6 py-3 text-sm font-medium text-[#512D3B] hover:border-[#C2185B]"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
