# Proofpack

Describe a pack to Claude and get a live 3D mockup. Edit it, then get your client to approve it from a link.

Claude writes the copy and draws the artwork, using the customer's own plan. Proofpack stores, renders, edits, versions, shares and locks it. **There is no AI inside the app and there are no AI keys.**

## Try it

1. Open **https://proofpack-three.vercel.app** and choose **Create a free studio**. There is no login.
2. Choose **Copy MCP link**. The link is private to your studio.
3. In Claude, open **Settings → Connectors → Add custom connector** (some versions show it under **Customize → Connectors**). Name it `Proofpack`, paste the link and add it. On Team and Enterprise plans, an owner has to add it.
4. In a new chat, turn Proofpack on and ask:
   > Use Proofpack to make a stand-up pouch for Monsoon Chai, a loose-leaf masala chai brand. Deep green matte pack, warm gold accents, and an illustration of a steaming chai glass with cardamom. 200 g.
5. The pack appears in your studio within a few seconds. Open it, change anything and save.
6. Choose **Share with client**, open the link on a phone and approve it.
7. Back in Claude, try: "What did the client say about the chai pouch?"

Claude's free plan allows one custom connector, so remove any other one first.

## What Claude can do

| Tool | Does |
|---|---|
| `create_mockup` | Creates a mockup with copy, colours, finish and SVG artwork, on a built-in or uploaded shape |
| `update_mockup` | Changes only the fields sent, and keeps edits made by people |
| `get_mockup` | Reads the design, its status and client comments |
| `list_mockups` | Lists the studio's mockups |
| `list_models` | Lists the STL shapes uploaded to the studio |
| `list_artwork` | Lists the TIFF, PNG and JPG artwork uploaded to the studio |

## Shapes

Built in: pouch, carton, can, slim can, steel water bottle, bottle, glass perfume bottle, dropper bottle, pump bottle, squeeze tube, cream jar, supplement tub and low-top sneaker. You can also upload an STL: its separate parts (cap, strap, handle) can be picked, dragged, swung round, coloured or hidden, and the STL can be replaced without losing the design.

The sneaker has six colours: base leather, overlays, patch and outsole, eyestay and logo, collar, and midsole. The star side patch follows Comet's mark, so it's off by default for other brands.

For more realistic shoes, set the toe box, laces, lining, stitching, patch edge and outsole separately, and choose a leather, suede or canvas upper.

**Templates** includes recreations of the Comet X Lows (Starburst, Chestnut, Cortado and Nightcrawler), FIKN Casanova and Diet Coke. They were modelled from the brands' product pages, not from official 3D files or artwork, so lettering and proportions are close but not exact. They're unofficial: names and marks belong to their owners. Get permission before using them commercially.

For anything else, choose **Upload STL** in the studio, then set which side is up, turn it, and pick whether print goes around it or on the front and back. To design on it from Claude: "Use my uploaded vase shape and design a label for…"

STLs can be up to 80 MB. Shapes over 120,000 triangles are simplified, and each studio holds 12.

## Drape artwork

In the editor, choose **Upload TIFF** under **Drape artwork**. The design wraps over the pack, including uploaded STL shapes. Choose whether it covers every side or the front only, then fit, size, slide or rotate it. **Keep the label text on top** adds the Proofpack text back.

From Claude, after uploading: "Drape my Sol Cola artwork over a gloss can."

For a can, a file about 2.08 times as wide as it is tall wraps edge to edge. TIFFs can be RGB, CMYK or greyscale, flattened, up to 200 MB and 120 megapixels. They are read in the browser, and a web-sized copy (up to 3,072 pixels) is stored, not the original. Each studio holds 20.

## Run it locally

`npm install`, `npm run build`, then `npm start -- -p 3210`. Without `DATABASE_URL` it uses a local database in `.data`.
With it running, `node scripts/check.mjs` tests the whole flow through a real MCP client.

## Deploy

A Vercel project with a Neon Postgres database connected (`DATABASE_URL`). Tables are created on first use.

## How it is built

Next.js, Three.js and Postgres. `models-src/build.py` makes the pack models and soft shadows in Blender, offline.

## Known limits

- The studio key is the only login. Anyone with the MCP link can edit that studio, and a lost key can't be recovered.
- STL files carry no colours, parts or label area, so an uploaded shape is one colour plus print. Very irregular shapes will stretch the design in places.
- CMYK artwork is converted without its colour profile, so screen colours are approximate. Layers, spot colours and dielines aren't interpreted.
- The barcode is a placeholder and won't scan. PNGs are for presentation, not print-ready artwork.
- An approval records a typed name and time. It isn't a legal e-signature.
