# CloakPay design: the security envelope

Banks print a fine blue tint inside envelopes so the contents can't be read through the paper. CloakPay borrows that one object. The amount is printed in the open; who it's for sits behind the tint.

## Rules
- **The tint means private.** Use `.tint` or `.sealed` only on something private: the recipient, the private balance, the account gate. Never as decoration.
- **Night is the inside of the envelope.** `.night` (`#0c1350`, a fine crosshatch and one soft glow) sits behind the home hero, the "Sealed inside" half of the cutaway, the closing band and the top of a payment link. Like the tint, it only ever means "private".
- **The guilloche rosette is the signature.** `components/Guilloche.tsx` draws the banknote anti-copy rosette from math; it fades in and turns very slowly. It is centred under the request slip in the hero, so the slip reads as a cheque resting on the envelope's lining. Keep it at low opacity, never behind body text, and only on night.
- **Paper and ink everywhere else.** Background `#eef0f4`, sheets `#fff`, lines `#dde0e6`, ink `#12151c`.
- **Ultramarine `#2a39c8` is for actions and the tint.** On night, the primary button is paper (`.btn-paper`). Status colours (green, amber, red) are muted so a list of them stays calm.
- **Type.** Archivo for headings, set wide (`font-stretch: 112%`) and heavy (800): the face of security printing. Hanken Grotesk for body, IBM Plex Mono for amounts, addresses and the uppercase field labels (`.signage`).
- **Gated pages show what's behind them.** `ReceiverGate preview={…}` renders a static picture of the page blurred under the gate card (`.behind-glass`), so a visitor sees what they are about to open.
- **Numbered steps only for real sequences:** the payer's checkout, and how-it-works.
- **Two animations:** the seal drawing over the address on load, and the rosette's fade-in and slow turn. Both stop under reduced motion.

## Showcase mode
`?showcase=1` on any page turns it on for the tab, `?showcase=0` turns it off (lib/showcase.ts). The account gate opens with a stand-in wallet, links are kept in sessionStorage, `/p/demo` shows a checkout with real SODAX API quotes and a simulated payment, and Your links shows sample links in every state with a simulated shield. Nothing signs, writes to the database or moves money. `/p/demo` without the flag says the link doesn't exist.

## Building blocks
`globals.css` keeps the old class names (`board`, `pane`, `btn-aqua`, `btn-pearl`, `lamp-*`, `field-*`) and redefines them for this system. It adds `.tint`, `.sealed`/`.sealed-under`, `.seal-tag`, `.seg` and `.step-no`.
