# CloakPay design: the security envelope

Banks print a fine blue tint inside envelopes so the contents can't be read through the paper. CloakPay borrows that one object. The amount is printed in the open; who it's for sits behind the tint.

## Rules
- **The tint means private.** Use `.tint` or `.sealed` only on something private: the recipient, the private balance, the account gate. Never as decoration.
- **Paper and ink everywhere else.** Background `#f3f4f6`, sheets `#fff`, lines `#dde0e6`, ink `#12151c`.
- **Ultramarine `#2f3fbf` is for actions and the tint.** Status colours (green, amber, red) are muted so a list of them stays calm.
- **Type.** Schibsted Grotesk for headings (700, tight tracking), Hanken Grotesk for body, IBM Plex Mono for amounts, addresses and the uppercase field labels (`.signage`).
- **Numbered steps only for real sequences:** the payer's checkout, and how-it-works.
- **One animation:** the seal drawing over the address on load. Respect reduced motion.

## Building blocks
`globals.css` keeps the old class names (`board`, `pane`, `btn-aqua`, `btn-pearl`, `lamp-*`, `field-*`) and redefines them for this system. It adds `.tint`, `.sealed`/`.sealed-under`, `.seal-tag`, `.seg` and `.step-no`.
