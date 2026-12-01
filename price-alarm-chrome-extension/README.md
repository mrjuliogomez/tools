# Price Alarms

A Chrome extension that watches live market prices on [Hyperliquid](https://hyperliquid.xyz) and sounds a looping siren when a price crosses a level you set. It runs in the background with no tab open, and a bell icon in the toolbar opens the panel where you add, edit, pause and delete alarms.

## What it does

1. Reads every market from the exchange's public price stream, with no login, no wallet and no key.
2. Checks each active alarm on every price message.
3. When a level is crossed it loops a siren until you press Silence, speaks the market and price, shows a desktop notification and turns the badge red.
4. Sounds a separate alarm when the price feed has been silent for two minutes while any alarm is armed.

Each alarm fires once and switches itself off, so a price sitting on a level produces a single siren. The badge on the bell shows the live price of your first active alarm.

## Install

1. Download this folder to a permanent place on your machine.
2. Open `chrome://extensions` and switch on Developer mode.
3. Click Load unpacked and select the `price-alarm-chrome-extension` folder.
4. Click the bell in the toolbar and press Test sound.

## Limits

It warns and does nothing else, it places no orders and holds no account access. It runs only while Chrome is open and the machine is awake with the volume up. Prices are mid prices from the public feed, which can differ slightly from the mark price an exchange uses for margin.

## Files

| File | Role |
|---|---|
| `manifest.json` | Extension definition and permissions |
| `sw.js` | Background worker holding the price stream, the alarm checks and the watchdog |
| `popup.html`, `popup.js` | The toolbar panel |
| `offscreen.html`, `offscreen.js` | Generates and loops the siren |

## Changes

| Version | Change |
|---|---|
| 1.0.1 | Fixes an alarm that had been switched off turning itself back on. The panel used to send its whole copy of the alarm list on every click, so an out-of-date copy could undo a recent change. Each click now sends only the one change it makes. |
| 1.0.0 | First release. |
