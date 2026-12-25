# Risks

## Reading a position (layer 1)

Safer never holds funds and never asks for a key. Its figures can still be wrong or late. They depend
on the protocol's oracle, which [lags a fast market by minutes](verification.md#how-old-the-prices-are),
and on the server that answers our reads. The web app does not watch a loan while its page is closed.
Check the protocol's own interface before you act on a number.

## Automatic protection (layer 3, not built)

This layer will repay debt from a reserve that you fund. It will ask you to accept these risks first,
and will record when you did.

1. **You can lose the whole reserve.** A key that Safer operates signs for it. If that key is stolen
   or misused, the reserve is gone, and a Stellar transaction cannot be reversed.
2. **You can still be liquidated.** The price can fall faster than the oracle updates. The reserve or
   your limit can run out. The network, the protocol or Safer itself can be down.
3. **Nobody pays you back.** Safer does not insure positions or refund losses.

How you stop the protection and recover the reserve is not designed yet. Layer 3 will not ship until
you can do both without our help.
