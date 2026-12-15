# Refund and shipping policies: questions for the client, and draft wording

Cashfree's merchant review expects two pages on the live site: a **Refund & Cancellation policy**
and a **Shipping & Delivery policy**. The wording below says only what the platform does today.
Anything the client still has to decide is a blank, marked `[Q n]`, which points to the question
in Part A. Once the client answers, these drafts become the two pages.

Draft of 15 Dec 2026. Comments in the source (`<!-- -->`) name the code each sentence comes from;
they are for the team and do not show when this file is rendered.

## Part A: questions for the client

**Before the review**

1. **Will online ordering be switched on when Cashfree reviews the site?** Since 14 Dec, buyers
   send sellers an enquiry instead of ordering (DECISIONS.md). If ordering stays off, the
   policies describe a service the site does not offer yet, and Cashfree may ask about that.

**Cancelling and refunds**

2. **Can a buyer cancel an order they have already paid for, before it is sent out?** If so, is
   the refund full, and does our team check it first? Today a buyer can cancel only an unpaid
   order; a paid order can be refunded only by our team.
3. **Once an order is out for delivery, can it still be cancelled?** Is the delivery charge, or a
   fee, kept? Today our team can refund it. The driver is then told not to hand the goods over, and
   our team arranges their return to the seller by phone; nothing in the system tracks that.
4. **Is 3 days right for cancelling an unpaid order?** (Decision C8.) Today an order not paid
   within 3 days is cancelled, and the buyer is told they were not charged.
5. **Cash on delivery: offered or not?** (Decision C2.) The checkout shows "Pay on delivery", but
   orders are sent out only once paid online.
6. **How long does a buyer have to report damaged, short or wrong items?** The decision on record
   says 24 hours from delivery. The message buyers get today says "Tell us within N days", where N
   is the payout hold (an admin setting, 3 days by default).
7. **What does the buyer get for damaged, short or wrong items?** The decision on record says
   replacement, with "no returns and no refunds". What happens if a replacement is impossible
   (out of stock, seller gone)? Is there any return for a change of mind?
8. **How many working days do we promise for a refund to arrive?** Do refunds include the GST and
   the delivery charge?
9. **How does a buyer report a problem or ask for a refund?** Today there is the support form on
   the website, which takes a message but not photos or an order number field. Should they also
   be able to email or phone? How do they send photos? What are the support hours?

**Delivery**

10. **Who delivers: our own drivers, or the sellers' trucks?** The decision on record says our
    own staff. The task list still shows this as open, and the site used to say "by the seller".
11. **How is the delivery charge worked out?** Today it is ₹250 when the goods come to under
    ₹1,999 before GST, and free from ₹1,999, unless set differently for a pincode or by a seller.
    Are these figures real, and should the ₹1,999 include GST? Should quantity, weight or
    distance count? The Terms already say the charge depends on distance, quantity and site
    access, which the system does not do; the Terms will be rewritten to match your answer.
12. **Which pincodes and sellers are we starting with, and what delivery time can we promise?**
    Today the buyer picks a slot (today afternoon, tomorrow morning or tomorrow afternoon). Our
    team can also type a delivery time on each product, which buyers see on it; it should only
    say what we can keep to.
13. **What happens when the buyer is not there, or the site can't be reached?** The decision on
    record is: leave the goods as the buyer instructed, with a photo as proof. That isn't built
    yet, so today such a delivery can't be completed. Redeliver, and at whose cost? Or cancel and
    refund?
14. **Is unloading included, and with what limits** (floor, distance from the vehicle, heavy
    items)?

**Company details (already asked; listed here so this list is complete)**

15. The brand name as written on the site, the legal entity's name, the registered address, the
    grievance officer, a support phone number that someone answers, and which email domain is
    real.

**Two more**

16. **What happens to a paid order we can't deliver** (seller out of stock or gone, no driver)? Is
    it refunded in full, within how many days, without the buyer asking? Today nothing refunds it
    automatically; our team refunds it by hand.
17. **Is Buy N Build the seller, or a marketplace between buyer and seller?** The Terms say "we
    are not the seller" and that the contract is between buyer and seller. The decisions on
    record say the platform takes the money, delivers with its own staff and replaces damaged
    goods. The Privacy Policy mentions "logistics partners". The policies, the Terms and the
    Privacy Policy must all say the same thing, so this decides how all three are worded.

## Part B: draft wording

### Refund & Cancellation Policy

This policy covers construction materials ordered and paid for on [brand, Q15], run by [legal
entity, Q15].

**Cancelling an order you haven't paid for**

You can cancel an order you have not paid for at any time from **Your orders**. No money is
taken. If a payment is still going through, wait a few minutes and try again.
<!-- orders.service.ts cancel(); UnpaidOrderActions.tsx; PAYMENT_PENDING -->

An order that is not paid within [3 days, Q4] is cancelled automatically, and we let you know.
You are not charged.
<!-- orders.service.ts UNPAID_ORDER_DAYS = 3; order-messages.ts expiry message -->

**Cancelling an order you have paid for**

[Q2, Q3: whether and until when a paid order can be cancelled, whether the refund is full, and
any charge kept.] To ask, contact us (see below) with your order number.
<!-- Today: buyer cannot cancel a paid order; admin refunds only (refunds.service.ts) -->

**Refunds**

Refunds are made by our team, through our payment partner Cashfree Payments, back to the payment
you made. [Q5: how cash-on-delivery payments are refunded, if cash on delivery is offered.] We tell you when a refund has been issued. It then usually takes [Q8] working days to
reach your account, depending on your bank.
<!-- refunds.service.ts; cashfree.ts createCashfreeRefund on the original Cashfree order;
     order-messages.ts "It can take a few working days to reach your account." -->

A refund can be for the whole order or part of it. [Q8: whether GST and the delivery charge are
refunded.]
<!-- refunds.repository.ts: full or partial, never more than the order total -->

If we can't deliver an order you have paid for, [Q16].

**Payments we can't use**

If you pay twice, pay a different amount from your order total, or pay for an order that has
already been cancelled, we hold the payment and refund all of it to you. You don't need to ask.
<!-- unapplied.ts (four reasons); unapplied-payments.service.ts; checkout copy -->

**Damaged, short or wrong items**

Check your materials when they arrive. Note any shortage, damage or wrong item on receipt, and
report it within [Q6] of delivery, with your order number and photographs [Q9: how to send
them]. We will [Q7: replace
the items / refund you]. [Q7: whether change-of-mind returns are accepted.]
<!-- legal-content.ts Terms s.7 (inspect on delivery, photographs, order reference);
     DECISIONS.md 2026-09-06 damage model -->

**How to reach us**

[Q9, Q15: support form, email address, phone number, support hours.] Grievance officer: [Q15].

### Shipping & Delivery Policy

**Where we deliver**

Whether we can deliver depends on your pincode. If we can't deliver an order to yours, the site
tells you when you place it, and that order is not placed. [Q12: launch pincodes.]
<!-- seller pincodes; orders.service.ts "We do not deliver to {pincode} yet." -->

**Delivery charges**

The delivery charge is part of your order total, which you see before you pay. Once your order
is placed, its delivery charge doesn't change. [Q11: how it is worked out.]
<!-- quote endpoint; CheckoutPage.tsx; About page -->

**Who delivers**

[Q10.]

**When it arrives**

You choose a delivery slot at checkout. Slot times are estimates. [Q12: what time we commit to.]
<!-- CheckoutPage.tsx slots; Terms s.7 "Delivery windows are estimates" -->

If your basket has items from more than one seller, it becomes one order per seller. Each order
has its own delivery charge and may arrive on a different day.
<!-- orders.service.ts MIXED_SELLERS; CheckoutPage.tsx split basket copy -->

**Receiving your order**

When your order is sent out, you get a 6-digit delivery code on your order page. Read it to the
driver when the materials arrive. That code confirms the delivery.
<!-- delivery.service.ts; OrderHistory.tsx "Read this to the driver" -->

Make sure a heavy vehicle can reach your site, and that someone is there to receive and check the
materials. [Q13: what happens if nobody is there.] [Q14: unloading.]
<!-- Terms s.7 -->

**Problems with a delivery**

See "Damaged, short or wrong items" in our Refund & Cancellation Policy.
