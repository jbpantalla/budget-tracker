# Orbit design reference

Five phone screens at 390 x 844. Read the HTML source for exact sizes, colours and positions.
`x-dc`, `sc-for`, `{{...}}` and `support.js` belong to the design tool. Do not copy them into the app. The script at the end of each file shows how the shapes are calculated.
All names and amounts are samples.

## Look

- Background: pure black, always. There is no light version.
- Font: Saira. 300 for large amounts, 500 for text, 600 for headings and the current menu item.
- Text: white, #C9C9C9 for secondary, #A6A6A6 for menu items. Thin lines: #3A3A3A or #4A4A4A.
- Colour is kept for categories and warnings. Buttons are white or outlined.
- Warnings, overdue and below zero: #FF4D4D, always with words, never colour alone. #FF8F66 means Food only, so where outlook.html uses it for below zero, use #FF4D4D.
- Planned items have no category, so they are grey (money out) or a white ring (money in).

| Category | Colour |
|---|---|
| Food | #FF8F66 |
| Groceries | #FFC965 |
| Transport | #78B9FF |
| School | #E2C2FF |
| Bills | #FF9CC0 |
| Health | #8EE3C2 |
| Shopping | #C7E86B |
| Other, everything else | #C9C9C9 |

## Ideas that carry through

- A planet is money. Its area, not its width, follows the amount.
- Filled planet = spent. White outlined circle = received.
- The outer ring on Home has one mark per day of the month. Past days and today are lit.
- The category picker puts the planets in orbit around the amount.
- The Outlook line is the balance over time. The dotted line is zero.
- On Monthly, the disc is what was spent, in one band per category (top 4, then grey). The white ring is what was received. Overspent: the disc is larger than the ring, and the ring is drawn on top.
