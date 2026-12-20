export interface ProductCallout {
  label: string;
  /** CSS position offset inside the 3D product stage region (desktop only) */
  top: string;
  sideOffset: string;
}

export interface ShowcaseProduct {
  id: "jacket" | "watch" | "headphones" | "backpack" | "sneaker";
  indexLabel: string;
  eyebrow: string;
  name: string;
  tagline: string;
  description: string;
  highlights: string[];
  details: string[];
  styleDirection: string;
  callouts: ProductCallout[];
  modelUrl: string;
  /** Target visual height (world units) after bounding-box normalization */
  targetHeight: number;
  /** Initial rotation Y (radians) so the product faces the camera heroically */
  baseRotationY: number;
  baseTiltX?: number;
  baseTiltZ?: number;
  /** Side of the stage for the chapter's 3D product focus (desktop) */
  chapterSide: "right" | "left";
  /** Final 5-product lineup transform [x, y, z] and scale multiplier */
  lineupPosition: [number, number, number];
  lineupRotationY: number;
  lineupScale: number;
  /** Accent hex used delicately for progress indicator & markers */
  accent: string;
}

export const SHOWCASE_PRODUCTS: ShowcaseProduct[] = [
  {
    id: "jacket",
    indexLabel: "01",
    eyebrow: "01 / HERITAGE",
    name: "Heritage Leather Jacket",
    tagline: "Character in every detail.",
    description:
      "A timeless outerwear statement with a rugged character and an effortlessly confident silhouette. Designed to bring a distinctive edge to everyday style.",
    highlights: [
      "Rugged leather-inspired appearance",
      "Structured collar and shoulder silhouette",
      "Detailed front closure and pocket design",
      "Distinctive seams, folds and surface texture",
    ],
    details: [
      "Collar and neckline",
      "Front closure",
      "Chest and side pockets",
      "Sleeves and overall silhouette",
    ],
    styleDirection: "Vintage-inspired, confident, timeless and rugged.",
    callouts: [
      { label: "Structured collar", top: "24%", sideOffset: "10%" },
      { label: "Front closure", top: "48%", sideOffset: "5%" },
      { label: "Pocket & seam detail", top: "68%", sideOffset: "12%" },
    ],
    modelUrl: "/models/optimized/jacket.glb",
    targetHeight: 2.35,
    baseRotationY: -0.22,
    chapterSide: "right",
    lineupPosition: [0, 0.08, 0.25],
    lineupRotationY: 0,
    lineupScale: 0.72,
    accent: "#7B5238",
  },
  {
    id: "watch",
    indexLabel: "02",
    eyebrow: "02 / PRECISION",
    name: "Precision Smartwatch",
    tagline: "Time, refined to its essentials.",
    description:
      "A contemporary wearable design that brings together a refined form, a distinctive watch face and an everyday-ready profile.",
    highlights: [
      "Watch-face design and visible display",
      "Case shape and side profile",
      "Strap construction and proportions",
      "Refined wearable form",
    ],
    details: [
      "Display and bezel",
      "Watch case",
      "Side profile",
      "Strap and fastening design",
    ],
    styleDirection: "Modern, minimal, refined and functional.",
    callouts: [
      { label: "Display & bezel", top: "30%", sideOffset: "10%" },
      { label: "Sculpted case", top: "50%", sideOffset: "4%" },
      { label: "Strap proportions", top: "72%", sideOffset: "11%" },
    ],
    modelUrl: "/models/optimized/watch.glb",
    targetHeight: 1.95,
    baseRotationY: -0.45,
    baseTiltX: 0.08,
    chapterSide: "left",
    lineupPosition: [-1.42, -0.08, 0.55],
    lineupRotationY: -0.35,
    lineupScale: 0.62,
    accent: "#4F83F1",
  },
  {
    id: "headphones",
    indexLabel: "03",
    eyebrow: "03 / IMMERSION",
    name: "Immersive Headphones",
    tagline: "A different perspective on sound.",
    description:
      "A focused audio accessory with a comfortable-looking over-ear design, distinctive ear cups and a clean, balanced silhouette.",
    highlights: [
      "Over-ear ear cup design",
      "Headband structure",
      "Cushion and outer-shell detailing",
      "Balanced overall proportions",
    ],
    details: [
      "Left and right ear cups",
      "Headband construction",
      "Ear cushions",
      "Outer housing",
    ],
    styleDirection: "Immersive, expressive, contemporary and comfortable-looking.",
    callouts: [
      { label: "Headband arch", top: "24%", sideOffset: "10%" },
      { label: "Over-ear cups", top: "52%", sideOffset: "5%" },
      { label: "Cushion contour", top: "70%", sideOffset: "11%" },
    ],
    modelUrl: "/models/optimized/headphones.glb",
    targetHeight: 1.95,
    baseRotationY: 0.28,
    chapterSide: "right",
    lineupPosition: [1.45, -0.02, 0.45],
    lineupRotationY: 0.35,
    lineupScale: 0.65,
    accent: "#20BDD6",
  },
  {
    id: "backpack",
    indexLabel: "04",
    eyebrow: "04 / EXPLORATION",
    name: "Explorer Leather Backpack",
    tagline: "Designed to go further.",
    description:
      "A distinctive backpack design with a structured profile and practical-looking storage details. A statement accessory for everyday journeys and exploration.",
    highlights: [
      "Structured backpack silhouette",
      "Front pocket and compartment design",
      "Shoulder strap construction",
      "Surface texture and exterior detailing",
    ],
    details: [
      "Main compartment",
      "Front storage pockets",
      "Shoulder straps",
      "Exterior fastening details",
    ],
    styleDirection: "Adventurous, practical, rugged and timeless.",
    callouts: [
      { label: "Main compartment", top: "28%", sideOffset: "10%" },
      { label: "Front storage pocket", top: "54%", sideOffset: "5%" },
      { label: "Surface texture", top: "72%", sideOffset: "12%" },
    ],
    modelUrl: "/models/optimized/backpack.glb",
    targetHeight: 2.1,
    baseRotationY: -0.3,
    chapterSide: "left",
    lineupPosition: [-2.78, -0.08, -0.25],
    lineupRotationY: -0.25,
    lineupScale: 0.64,
    accent: "#9272E8",
  },
  {
    id: "sneaker",
    indexLabel: "05",
    eyebrow: "05 / SIGNATURE",
    name: "Urban Signature Sneaker",
    tagline: "Every step makes a statement.",
    description:
      "A contemporary footwear silhouette that combines expressive proportions, distinctive upper detailing and a carefully shaped sole.",
    highlights: [
      "Upper construction and visible material details",
      "Lace and fastening design",
      "Sole profile and shape",
      "Overall sneaker silhouette",
    ],
    details: [
      "Toe box",
      "Upper and side profile",
      "Midsole and outsole",
      "Heel and fastening details",
    ],
    styleDirection: "Urban, expressive, modern and versatile.",
    callouts: [
      { label: "Upper profile", top: "36%", sideOffset: "10%" },
      { label: "Toe box & lacing", top: "54%", sideOffset: "4%" },
      { label: "Shaped sole", top: "68%", sideOffset: "12%" },
    ],
    modelUrl: "/models/optimized/sneaker.glb",
    targetHeight: 1.28,
    baseRotationY: 0.45,
    baseTiltX: 0.05,
    chapterSide: "right",
    lineupPosition: [2.78, -0.34, -0.15],
    lineupRotationY: 0.55,
    lineupScale: 0.72,
    accent: "#35B9A1",
  },
];

/**
 * Master scroll timeline segments (0 → 1) for continuous scrub choreography.
 */
export const TIMELINE_SEGMENTS = {
  heroEnd: 0.11,
  chapters: [
    { start: 0.11, end: 0.265 }, // 01 jacket
    { start: 0.265, end: 0.42 }, // 02 watch
    { start: 0.42, end: 0.575 }, // 03 headphones
    { start: 0.575, end: 0.73 }, // 04 backpack
    { start: 0.73, end: 0.88 }, // 05 sneaker
  ],
  finaleStart: 0.88,
  finaleEnd: 1.0,
} as const;
