# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sbx20100804/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/sbx20100804/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads a sealed DefiLlama snapshot of 758 protocols,
ranks the 198 that record no token by an implied value built only from that
snapshot — TVL, seven-day growth, category, chain breadth and how long each
protocol has run with no token — and hands every ranked protocol a concrete
seven-step farm plan with costs and times. A dark, offline dashboard shows
the board, a detail view per protocol (the model line by line), a live-token
tab for the tokens that already trade, and search / category / chain filters
with sorting.

The model (radar-2) is stated in full on the page and in `lib/model.ts`:

```
implied value = TVL x category multiple x growth multiplier
                x chain multiplier x maturity multiplier
```

- Category multiple: 0.15–0.50 by what the protocol does (prediction markets
  and derivatives highest, bridges and liquid staking lowest).
- Growth: 7-day TVL change clamped to −50%…+150%, at 0.006 per point.
- Chains: +0.02 per chain, up to ten.
- Maturity: 0.72 under 90 days with no token on record, rising to 1.00 at
  730 days; 0.80 when no listing date is on record.

The board covers all 40 watchlist protocols plus 158 early pre-token
protocols the watchlist leaves out, once wrapped / staked / bridged products
of tokens that already trade are set aside. Nothing here predicts whether or
when a token is issued, and "records no token" means exactly that — what the
record says, not proof a protocol has none.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

`main.ts` (Node 22, standard library only) reads `/input/snapshot.json` by
default, writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and
`dossier.json` under `/output`. Open `out/dashboard/index.html` to use the
dashboard offline — no network, no framework.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)</sub>
