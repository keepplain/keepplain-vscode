import { ok, unavailable } from '../http';
import { orders } from '../orders';
import { retry } from '../retry';

/**
 * The payment provider calls this when a charge settles.
 * It may call more than once for the same event.
 */
export async function onPayment(event) {
  if (!verify(event)) {
    return unauthorized();
  }

  const order = await retry(() => orders.markPaid(event.data.id), {
    tries: 3,
    delays: [1000, 4000, 16000],
    key: event.id,
  });

  if (!order) {
    return unavailable();
  }

  return ok(order);
}
