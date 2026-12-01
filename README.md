# vanta-clothing

Character creator, clothing and barber shops, plastic surgeons, and saved outfits for
[Vanta Core](https://github.com/Vanta-Core-FiveM/vanta-core). Forked from qb-clothing.

## Features

- First-character creator, opened by [vanta-multicharacter](https://github.com/Vanta-Core-FiveM/vanta-multicharacter) for new characters
- Clothing stores, barbers and surgeons around the map (`Config.Stores`), with blips
- Saved outfits per character, outfit changers, and job/gang clothing rooms with preset outfits
- `/refreshskin` to reload your saved appearance

## Requirements

- [vanta-core](https://github.com/Vanta-Core-FiveM/vanta-core)
- [oxmysql](https://github.com/overextended/oxmysql)
- [vanta-target](https://github.com/Vanta-Core-FiveM/vanta-target) for the stores (without it, or with `setr UseTarget false`, stores use walk-in areas with [E])

PolyZone is not needed.

## Installation

Put this folder in your `resources` directory and add, after `vanta-core`:

```cfg
ensure vanta-clothing
```

There is no SQL to import: the `playerskins` and `player_outfits` tables are created on first start.

## Limits

Saved skins and outfits come from the client, so the server checks them:

- Only models from `Config.ManPlayerModels` / `Config.WomanPlayerModels` can be saved
- Skins and outfits larger than `Config.MaxSkinBytes` (32 KB; real saves are a few KB) or that aren't valid JSON are refused
- Each character can save up to `Config.MaxOutfits` outfits (30), with names up to 50 characters

## QBCore compatibility

The resource also answers to `qb-clothing`, and every event is registered under both of its old prefixes
(`qb-clothing:` and `qb-clothes:`), so resources that open the clothing menu or load clothing keep working.

## Credits

Based on qb-clothing by the QBCore Framework team and contributors; their history is kept in this repository's git log.

## License

GPL-3.0, see [LICENSE](LICENSE).
