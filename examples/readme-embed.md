# Embed rendered images

Add the links to your root `README.md` after the images reach the same branch. Keep the paths in sync with `output_dir`, `filename` and `format`. Your README stays under your control when the CLI or Action writes new files.

## Two standalone cards

[The GitHub example](profile-bits.yml) produces these files. The default `output_pair: false` uses the selected theme.

```markdown
![GitHub account stats](./profile-bits/stats.svg)
![Most-used GitHub languages](./profile-bits/languages.svg)
```

## A paired dashboard

[The portfolio example](portfolio.yml) needs a public HTTPS endpoint in place of `https://data.example/metrics.json`. Supply the fields `downloads` and `builds`. Its two GitHub repository cards and two JSON cards combine into a 968×328 PNG.

With `output_pair: true` the base file is light. The `-dark` file is dark. Include both in one picture.

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile-bits/portfolio-dark.png">
  <img src="./profile-bits/portfolio.png" alt="Hello-World and Spoon-Knife repository metrics, downloads and builds">
</picture>
```

To link to each project separately, use the individual card files instead. The same naming rule applies to `hello.png`, `spoon.png`, `downloads.png` and `builds.png`. Update the descriptions when you change the projects or metrics.

The [example slide](slide.html) shows how to use the sample image outside GitHub.
