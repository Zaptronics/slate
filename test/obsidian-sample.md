---
title: Obsidian sample
aliases: [Sample note]
---

# Obsidian sample

A paragraph with ==highlighted text==, ~~struck text~~, a %%hidden comment%% and the tags #project and #area/home.
Not tags: #123, a link [with a hash](https://example.com/#part), `#code` and a heading-like word#inside.

Maths inline $e^{i\pi} + 1 = 0$, while prices like $5 and $10 stay text.

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$

> [!note]
> A plain note callout.

> [!tip] Keep **this** in mind
> A body with ==highlighted== words.

> [!warning]- Folded until opened
> Hidden until the title is clicked.

> [!faq]+ Open but foldable
> - one
> - two

> [!unheardof] An unknown kind looks like a note
> Text.

> [!IMPORTANT]
> GitHub style, in capitals.

> An ordinary quote stays a quote.

Here is a footnote[^1], a named one[^named] and an inline one^[Inline notes are numbered too.].
A second mention of the first[^1] keeps its number, and [^missing] has no definition.

[^1]: The first footnote.
[^named]: A named footnote
    that carries on here.

%%
A whole comment block,
shown dimmed in Edit and Source, never in Preview or print.
%%

## Links

- [[Other note]]
- [[Other note#Some heading]]
- [[Other note#^abc123|Aliased block link]]
- [[#Links]]
- [[#^para1]]

A paragraph with a block ID. ^para1

![[picture.png|200]]

![[Other note#Some heading]]

![[report.pdf]]

| Column | With a footnote |
| --- | --- |
| ==marked== | see[^named] |

The end.
