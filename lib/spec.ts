import { z } from "zod";

export const SHAPES = ["pouch", "box", "can", "slimcan", "flask", "bottle", "perfume", "dropper", "pump", "tube", "jar", "tub", "sneaker", "custom"] as const;
export const SHAPE_NAMES: Record<(typeof SHAPES)[number], string> = { pouch: "Pouch", box: "Carton", can: "Can", slimcan: "Slim can", flask: "Steel bottle", bottle: "Bottle", perfume: "Perfume", dropper: "Dropper", pump: "Pump", tube: "Tube", jar: "Jar", tub: "Tub", sneaker: "Sneaker", custom: "Your shape" };
/** Packs with a separate wrapped label. The rest are printed all over. */
export const hasLabel = (s: { shape: string }) => ["bottle", "dropper", "pump", "jar", "tub"].includes(s.shape);
export const UPS = ["z", "y", "x", "-z", "-y", "-x"] as const;
export const FINISHES = ["matte", "satin", "gloss", "metallic", "powder"] as const;
export const LAYOUTS = ["classic", "bold", "minimal", "badge", "signature", "logo"] as const;
export const FONTS = ["grotesque", "serif", "condensed", "script", "mono", "rounded"] as const;
export const LIGHTS = ["studio", "softbox", "warm", "dramatic"] as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour such as #1F3A2E");

const auto = (d: string) => hex.or(z.literal("")).describe(d);
export const UPPERS = ["leather", "suede", "canvas"] as const;

/** Label art is only ever drawn through an <img>, where scripts can't run. This is a second line of defence. */
export function svgProblem(s: string): string | null {
  if (!s) return null;
  if (!/^\s*<svg[\s>]/i.test(s) || !/<\/svg>\s*$/i.test(s)) return "artworkSvg must be one complete <svg>…</svg> element";
  if (!/\bxmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/.test(s)) return 'artworkSvg needs xmlns="http://www.w3.org/2000/svg"';
  if (!/\bviewBox\s*=/.test(s)) return "artworkSvg needs a viewBox";
  if (/<\s*(script|foreignObject|iframe|image|style)\b|<!(?!--)|<\?|\son\w+\s*=|javascript:/i.test(s)) return "artworkSvg can only contain plain vector shapes (no script, style, image or foreignObject)";
  if (/(?:href|src)\s*=\s*["'](?!#)/i.test(s) || /url\(\s*["']?(?!#|["']#)/i.test(s)) return "artworkSvg can't load anything external";
  return null;
}

const off = (d: string) => z.number().min(-2).max(2).default(0).describe(d);
export const Part = z.object({
  i: z.number().int().min(0).max(39).describe("Part number from list_models"),
  name: z.string().trim().max(40).default("").describe("What it is, e.g. 'Cap' or 'Strap'"),
  color: hex.or(z.literal("")).default("").describe("Own colour. Empty = pack colour, with the print running over it"),
  x: off("Right (+) or left (-), as a share of the model's height"), y: off("Up (+) or down (-)"), z: off("Towards (+) or away from (-) the front"),
  turn: z.number().min(-180).max(180).default(0).describe("Degrees to swing the part round the model's upright axis"),
  hide: z.boolean().default(false),
});
export type Part = z.infer<typeof Part>;
export const fields = {
  name: z.string().trim().min(1).max(80).describe("Working title shown in the studio, e.g. 'Ember Roasters – dark roast pouch'"),
  shape: z.enum(SHAPES).describe("pouch = stand-up pouch (coffee, snacks); box = carton; can = standard drinks can; slimcan = tall slim 330 ml can; perfume = tinted glass perfume bottle with a block cap; sneaker = low-top court sneaker, coloured panel by panel; flask = insulated stainless-steel water bottle with a screw cap, ring and carry strap; bottle = small opaque capped bottle (cosmetics); dropper = serum or oil dropper bottle; pump = pump bottle (shampoo, soap); tube = squeeze tube (hand cream); jar = wide cream jar; tub = supplement or protein tub; custom = an STL the user uploaded (needs modelId from list_models)"),
  packColor: hex.describe("Main colour of the pack. perfume: colour of the glass. sneaker: base leather, laces and lining"),
  labelColor: hex.describe("bottle, dropper, pump, jar and tub: colour of the wrapped label. sneaker: toe and heel overlays. Other shapes are printed all over in packColor"),
  textColor: hex.describe("Colour of label text. Needs strong contrast with the pack (or label) colour. sneaker: logo, eyestay and piping"),
  accentColor: hex.describe("Rules, badge panel, caps, lids, pumps and pouch valve. flask: ring and carry strap. sneaker: side patch, tongue, heel tab and outsole"),
  trimColor: hex.describe("sneaker only: collar panel"),
  soleColor: hex.describe("sneaker only: midsole"),
  outsoleColor: auto("sneaker only: outsole rubber. Empty = accentColor"), liningColor: auto("sneaker only: padded lining. Empty = packColor"), laceColor: auto("sneaker only: laces. Empty = packColor"),
  toeColor: auto("sneaker only: toe box, above the toe overlay. Empty = packColor"), stitchColor: auto("sneaker only: thread, for contrast stitching. Empty = matches each panel"), pipingColor: auto("sneaker only: edge round the side patch. Empty = textColor"),
  upper: z.enum(UPPERS).describe("sneaker only: leather = smooth throughout; suede = napped suede overlays on smooth leather; canvas = woven throughout"),
  sidePatch: z.boolean().describe("sneaker only: raised star-with-tail patch on each side. It follows Comet's own mark, so leave it false for any other brand"),
  finish: z.enum(FINISHES).describe("powder = fine-grained powder coat, for steel bottles and tumblers"),
  layout: z.enum(LAYOUTS).describe("classic = centred, artwork between brand and product; bold = huge left-aligned product name, artwork below; minimal = small type, lots of space; badge = text on an accent-coloured panel, best with full-cover artwork; signature = one oversized brand wordmark (embossed up the glass on perfume, running round the pack on cans; logo = small artwork-and-brand logo high on the chest with a one-line brand and size lockup at the foot, best for drinkware). With cover artwork, only the tagline and size are printed over it; a slash in the tagline starts a new line. Layout is ignored on sneaker"),
  font: z.enum(FONTS).describe("Typeface for brand and product name"),
  brand: z.string().trim().max(40),
  product: z.string().trim().max(60).describe("Product name, the biggest words on the pack"),
  tagline: z.string().trim().max(90),
  details: z.string().trim().max(90).describe("Short facts, e.g. 'Whole bean · Notes of cocoa and fig'"),
  size: z.string().trim().max(30).describe("Net quantity, e.g. '250 g'"),
  backText: z.string().trim().max(420).describe("Short story or directions printed on the back"),
  artworkSvg: z.string().max(60000).superRefine((s, c) => { const p = svgProblem(s); if (p) c.addIssue({ code: "custom", message: p }); })
    .describe("Original vector illustration for the label. One <svg> with xmlns and viewBox=\"0 0 1000 1000\", transparent background, no text, plain shapes, paths and gradients only. Fill the viewBox. For artworkMode 'cover', draw edge to edge. Empty string for none"),
  artworkMode: z.enum(["emblem", "cover"]).describe("emblem = illustration placed in the layout; cover = pattern or scene behind the whole label"),
  artworkScale: z.number().min(0.3).max(2),
  valve: z.boolean().describe("Pouch only: show a coffee degassing valve"),
  modelId: z.string().regex(/^[\w-]{0,40}$/).describe("custom only: id of an uploaded STL, from list_models"),
  projection: z.enum(["wrap", "front"]).describe("custom only: wrap = print runs round the shape (round things); front = print on the front and back faces (flat or irregular things)"),
  modelUp: z.enum(UPS).describe("custom only: which axis in the STL file points up. Most STLs are z"),
  modelTurn: z.number().min(0).max(355).describe("custom only: degrees to turn the model so its front faces the camera"),
  printScale: z.number().min(0.3).max(1.5).describe("custom only: size of the printed design"),
  printY: z.number().min(-0.45).max(0.45).describe("custom only: moves the design up (+) or down (-), as a share of the height"),
  modelX: z.number().min(-1).max(1).describe("custom only: moves the whole model right (+) or left (-), as a share of its height"),
  modelY: z.number().min(0).max(1).describe("custom only: lifts the whole model off the floor, as a share of its height"),
  modelZ: z.number().min(-1).max(1).describe("custom only: moves the whole model towards (+) or away from (-) the front"),
  modelTilt: z.number().min(-90).max(90).describe("custom only: leans the whole model right (+) or left (-), in degrees"),
  parts: z.array(Part).max(40).describe("custom only: changes to separate parts of the uploaded STL, such as a cap or strap. Part numbers and positions come from list_models. List only parts that differ from how they were uploaded. This replaces the whole list, so send every changed part each time"),
  drapeId: z.string().regex(/^[\w-]{0,40}$/).describe("Id of artwork the user uploaded (TIFF, PNG or JPG), from list_artwork. It is draped over the pack surface. Empty string for none"),
  drapeArea: z.enum(["all", "front"]).describe("all = every side, or all the way round; front = front panel only"),
  drapeFit: z.enum(["cover", "contain", "stretch"]),
  drapeScale: z.number().min(0.2).max(3),
  drapeX: z.number().min(-0.5).max(0.5).describe("Slides draped artwork right (+) or left (-), as a share of the printed width"),
  drapeY: z.number().min(-0.5).max(0.5).describe("Slides draped artwork up (+) or down (-), as a share of the height"),
  drapeTurn: z.number().min(-180).max(180).describe("Rotates draped artwork, in degrees"),
  drapeText: z.boolean().describe("true keeps Proofpack's own text and illustration on top of draped artwork. false when the artwork already includes its own text"),
  backdrop: hex.describe("Studio background colour"),
  lighting: z.enum(LIGHTS),
};
export const Spec = z.object(fields);
export type Spec = z.infer<typeof Spec>;

export const DEFAULTS: Spec = {
  outsoleColor: "", liningColor: "", laceColor: "", toeColor: "", stitchColor: "", pipingColor: "", upper: "leather",
  name: "Untitled mockup", shape: "pouch", packColor: "#23483C", labelColor: "#F4F2EC", textColor: "#F4F2EC", accentColor: "#F2A33A",
  finish: "matte", layout: "classic", font: "serif", brand: "Your brand", product: "Product name", tagline: "", details: "", size: "",
  backText: "", artworkSvg: "", artworkMode: "emblem", artworkScale: 1, valve: false, trimColor: "#B9C9A6", soleColor: "#D3D1CE", sidePatch: false, modelId: "", projection: "wrap", modelUp: "z", modelTurn: 0, printScale: 1, printY: 0, modelX: 0, modelY: 0, modelZ: 0, modelTilt: 0, parts: [],
  drapeId: "", drapeArea: "all", drapeFit: "cover", drapeScale: 1, drapeX: 0, drapeY: 0, drapeTurn: 0, drapeText: false, backdrop: "#DDE2E6", lighting: "studio",
};

/** The colours each shape really uses, with the name a person would call them. */
export function colourParts(s: { shape: string }): [ColourKey, string][] {
  if (s.shape === "sneaker") return [["packColor", "Base leather"], ["labelColor", "Overlays"], ["accentColor", "Patch and outsole"], ["textColor", "Eyestay and logo"], ["trimColor", "Collar"], ["soleColor", "Midsole"]];
  if (s.shape === "perfume") return [["packColor", "Glass"], ["accentColor", "Cap"], ["textColor", "Print"]];
  if (s.shape === "flask") return [["packColor", "Bottle"], ["accentColor", "Ring and strap"], ["textColor", "Print"]];
  return [["packColor", "Pack"], ...(hasLabel(s) ? [["labelColor", "Label"] as [ColourKey, string]] : []), ["textColor", "Text"], ["accentColor", "Accent"]];
}
/** Sneaker colours that follow another one until they are set. */
export type AutoKey = "outsoleColor" | "liningColor" | "laceColor" | "toeColor" | "stitchColor" | "pipingColor";
export const SHOE_AUTO: [AutoKey, string, ColourKey][] = [["toeColor", "Toe box", "packColor"], ["laceColor", "Laces", "packColor"], ["liningColor", "Lining", "packColor"], ["stitchColor", "Stitching", "packColor"], ["pipingColor", "Patch edge", "textColor"], ["outsoleColor", "Outsole", "accentColor"]];
export type ColourKey = "packColor" | "labelColor" | "textColor" | "accentColor" | "trimColor" | "soleColor";
const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** On the badge layout, text sits on the accent panel and picks whichever ink reads better. */
export const badgeInk = (s: Spec) => (contrast(s.textColor, s.accentColor) >= 3 ? s.textColor : contrast("#16181D", s.accentColor) > contrast("#FFFFFF", s.accentColor) ? "#16181D" : "#FFFFFF");

/** Plain arithmetic print checks: no AI involved. */
export function printChecks(s: Spec): string[] {
  if (s.shape === "sneaker") return [];
  if (s.drapeId && !s.drapeText) return ["Draped artwork carries its own text, which can't be checked here. Check contrast and net quantity by eye."];
  const out: string[] = [];
  const ground = hasLabel(s) ? s.labelColor : s.packColor;
  if (s.layout !== "badge") {
    const c = contrast(s.textColor, ground);
    if (c < 4.5) out.push(`Text is hard to read: contrast is ${c.toFixed(1)}:1 against the ${hasLabel(s) ? "label" : "pack"} colour. Aim for 4.5:1 or more.`);
    if (s.artworkMode === "cover" && s.artworkSvg && s.layout !== "signature") out.push("Text sits directly on cover artwork. Keep the art quiet behind it, or use the badge layout.");
  }
  if (!s.size && !/\d\s?(ml|l|g|kg|oz)\b/i.test(s.details)) out.push("No net quantity on the pack. Most product labels need one.");
  if (s.product.length > 32) out.push("Long product name: it will be set small.");
  return out;
}
