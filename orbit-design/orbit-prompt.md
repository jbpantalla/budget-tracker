# Claude Code prompt: Orbit design

```
Read CLAUDE.md, receipt-tracker-design.md and everything in the orbit-design folder, starting with its README.md. Restyle the whole website in this "Orbit" look. This is a visual change only: do not change the database, the read-receipt function, or how any calculation works. Work on a new branch named feature/orbit-design from the latest main, and push it. I will open and merge the pull request.

<screens>
- Home, Add entry, Check the receipt, Outlook and History: match the five reference screens closely.
- Sign in, first-run setup, Scan, Plans, Monthly, Settings, entry details and all dialogs: design them in the same look, using the README rules.
- Every feature that exists now must still be there and work. If a reference screen leaves out something the app has, keep it and fit it in.
</screens>

<home_rules>
- The planets are this month's top 3 categories plus "Everything else". Planet area follows the amount, with a minimum size so small ones stay visible and a maximum so none covers the balance or another planet.
- Show the list of names and amounts under the picture. Colour is never the only way to tell categories apart.
- The balance must fit whether it is ₱0.00, ₱482,650.00 or -₱1,670.00. Shrink the text before letting it overflow. Round to whole pesos in the circle only if the exact amount is shown elsewhere on Home.
- With no spending yet, show the empty orbits and a short invitation to add the first entry.
- When a reserved amount or an overdue payment matters, keep the current messages.
</home_rules>

<details>
- Black background always. Remove the light version.
- Categories I add myself get a colour from a fixed set that stays the same every time, and always show their name.
- Bundle the Saira font with the site instead of loading it from Google. It must include the ₱ sign.
- Planets may glide gently into place when Home opens and move when I pick a category. Nothing keeps moving. Respect the reduced motion setting.
- Text contrast at least 4.5 to 1, tap targets at least 44px, visible keyboard focus, and labels for screen readers.
- On a computer, use the width properly. Do not just stretch the phone layout.
- Keep long lists plain and quick to read. The picture belongs on Home, Add entry and Outlook.
</details>

First show me a short plan, a list of the pieces you will reuse across screens, and a sketch of Plans and Monthly in this look. Wait for my OK.

Done when: all existing tests, lint, type check and build pass. Add tests for planet sizes, including zero, one category, one huge payment and more than 8 categories. Check every screen at 360px, 390px and 1280px with made-up data, and compare the five screens with the references. Finish with screenshots of every screen and a list of anything that differs from the reference.
```
