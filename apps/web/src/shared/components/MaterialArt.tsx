import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CATEGORY_SLUG } from '../lib/catalogue';

/**
 * Drawn pictures of building materials, one per category.
 *
 * They stand in where there is no photograph — a product nobody has shot yet,
 * a photo that fails to load — and decorate the storefront. Drawn, not
 * photographed, and never branded, so nobody mistakes one for the actual
 * product: a cement bag here is "cement", not anyone's bag.
 */

const INK = '#092634';
const NAVY = '#004E72';
const ORANGE = '#FF6E42';
const ORANGE_DARK = '#C6421B';
const MIST = '#DCEAF0';
const PALE = '#F7F9FA';
const LINE = '#C5D4DB';
const STEEL = '#657E89';
const STEEL_DARK = '#304B57';

function Ground({ width = 34 }: { width?: number }) {
  return <ellipse cx="60" cy="106" rx={width} ry="5" fill={INK} opacity="0.12" />;
}

function Bag() {
  return (
    <>
      <Ground width={32} />
      <path
        d="M34 28 Q32 22 38 22 L82 22 Q88 22 86 28 L92 98 Q92 103 87 103 L33 103 Q28 103 28 98 Z"
        fill={PALE}
        stroke={LINE}
        strokeWidth="1.5"
      />
      <path d="M36 22 L84 22 L82 30 L38 30 Z" fill={MIST} />
      <circle cx="60" cy="42" r="8" fill={NAVY} />
      <path d="M55 42 L59 46 L66 38" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M30 56 L90 56 L91.5 78 L28.5 78 Z" fill={ORANGE} />
      <rect x="40" y="62" width="40" height="4" rx="2" fill="#fff" opacity="0.95" />
      <rect x="46" y="70" width="28" height="3" rx="1.5" fill="#fff" opacity="0.7" />
      <line x1="34" y1="94" x2="86" y2="94" stroke={LINE} strokeWidth="1.5" strokeDasharray="3 3" />
    </>
  );
}

function Bars() {
  const rows: [number, number][] = [
    [88, 0],
    [88, 1],
    [88, 2],
    [77, 0.5],
    [77, 1.5],
    [66, 1],
  ];
  return (
    <>
      <Ground width={44} />
      {rows.map(([y, slot]) => {
        const offset = (slot - 1) * 11;
        return (
          <g key={`${y}-${slot}`} transform={`translate(${offset} 0)`}>
            <line x1="22" y1={y} x2="98" y2={y - 30} stroke={STEEL_DARK} strokeWidth="10" strokeLinecap="round" />
            <line x1="22" y1={y} x2="98" y2={y - 30} stroke={STEEL} strokeWidth="8" strokeLinecap="round" strokeDasharray="2 3" />
            <line x1="23" y1={y - 2} x2="97" y2={y - 32} stroke={LINE} strokeWidth="1.5" strokeLinecap="round" />
          </g>
        );
      })}
      <path d="M40 92 L48 56" stroke={ORANGE} strokeWidth="4" strokeLinecap="round" />
      <path d="M76 78 L84 42" stroke={ORANGE} strokeWidth="4" strokeLinecap="round" />
    </>
  );
}

function Sheets({ top, side, edge }: { top: string; side: string; edge: string }) {
  return (
    <>
      <Ground width={44} />
      {[0, 1, 2, 3].map((layer) => {
        const y = 78 - layer * 9;
        return (
          <g key={layer}>
            <path d={`M14 ${y} L58 ${y + 16} L58 ${y + 22} L14 ${y + 6} Z`} fill={side} />
            <path d={`M58 ${y + 16} L106 ${y - 2} L106 ${y + 4} L58 ${y + 22} Z`} fill={edge} />
            <path d={`M14 ${y} L62 ${y - 18} L106 ${y - 2} L58 ${y + 16} Z`} fill={top} />
          </g>
        );
      })}
      <path d="M30 46 Q50 40 70 34" stroke={side} strokeWidth="1.2" fill="none" opacity="0.7" />
      <path d="M38 52 Q58 46 82 38" stroke={side} strokeWidth="1.2" fill="none" opacity="0.7" />
      <path d="M50 58 Q70 52 92 44" stroke={side} strokeWidth="1.2" fill="none" opacity="0.7" />
    </>
  );
}

function Coil() {
  return (
    <>
      <Ground width={36} />
      <circle cx="58" cy="60" r="33" fill="none" stroke={ORANGE_DARK} strokeWidth="18" />
      <circle cx="58" cy="60" r="33" fill="none" stroke={ORANGE} strokeWidth="13" />
      {[26, 30, 34, 38].map((radius) => (
        <circle key={radius} cx="58" cy="60" r={radius} fill="none" stroke="#FFAE94" strokeWidth="1" opacity="0.8" />
      ))}
      <rect x="47" y="20" width="22" height="14" rx="3" fill="#fff" stroke={LINE} />
      <rect x="51" y="25" width="14" height="4" rx="2" fill={NAVY} />
      <path d="M88 76 Q100 86 98 102" stroke={ORANGE} strokeWidth="5" fill="none" strokeLinecap="round" />
      <line x1="98" y1="101" x2="97" y2="108" stroke="#D9A441" strokeWidth="3" strokeLinecap="round" />
    </>
  );
}

function Pipes() {
  const pipes: { y: number; body: string; rim: string }[] = [
    { y: 92, body: PALE, rim: LINE },
    { y: 76, body: '#FFB48F', rim: ORANGE_DARK },
    { y: 60, body: MIST, rim: STEEL },
  ];
  return (
    <>
      <Ground width={44} />
      {pipes.map((pipe) => (
        <g key={pipe.y}>
          <line x1="20" y1={pipe.y} x2="94" y2={pipe.y - 36} stroke={pipe.rim} strokeWidth="15" strokeLinecap="butt" />
          <line x1="20" y1={pipe.y} x2="94" y2={pipe.y - 36} stroke={pipe.body} strokeWidth="12" strokeLinecap="butt" />
          <line x1="22" y1={pipe.y - 3} x2="92" y2={pipe.y - 37} stroke="#fff" strokeWidth="2" opacity="0.8" />
          <ellipse cx="94" cy={pipe.y - 36} rx="4" ry="7.5" transform={`rotate(-26 94 ${pipe.y - 36})`} fill={pipe.rim} />
          <ellipse cx="94" cy={pipe.y - 36} rx="2.5" ry="5" transform={`rotate(-26 94 ${pipe.y - 36})`} fill={STEEL_DARK} />
        </g>
      ))}
    </>
  );
}

function Bucket({ body, swatches }: { body: string; swatches: string[] }) {
  return (
    <>
      <Ground width={32} />
      <path d="M32 44 Q60 8 88 44" stroke={STEEL} strokeWidth="3" fill="none" />
      <path d="M30 42 L90 42 L84 98 Q84 103 79 103 L41 103 Q36 103 36 98 Z" fill={body} />
      <path d="M33 62 L87 62 L85 84 L35 84 Z" fill="#fff" opacity="0.95" />
      {swatches.map((colour, position) => (
        <circle key={colour} cx={48 + position * 12} cy="73" r="5" fill={colour} />
      ))}
      <ellipse cx="60" cy="42" rx="31" ry="7" fill={MIST} stroke={body} strokeWidth="2" />
      <ellipse cx="60" cy="42" rx="24" ry="4.5" fill="#fff" opacity="0.7" />
      <path d="M40 46 Q40 54 43 54 Q46 54 46 47" fill={swatches[0]} />
    </>
  );
}

function Tiles() {
  const cells: [number, number][] = [];
  for (let row = 0; row < 3; row += 1) for (let column = 0; column < 3; column += 1) cells.push([row, column]);
  return (
    <>
      <Ground width={38} />
      <g transform="rotate(-8 60 64)">
        <rect x="22" y="26" width="76" height="76" rx="6" fill={LINE} />
        {cells.map(([row, column]) => (
          <g key={`${row}-${column}`}>
            <rect
              x={25 + column * 24.5}
              y={29 + row * 24.5}
              width="22"
              height="22"
              rx="3"
              fill={(row + column) % 2 === 0 ? NAVY : MIST}
            />
            <path
              d={`M${28 + column * 24.5} ${44 + row * 24.5} Q${36 + column * 24.5} ${36 + row * 24.5} ${44 + column * 24.5} ${40 + row * 24.5}`}
              stroke="#fff"
              strokeWidth="1"
              fill="none"
              opacity="0.35"
            />
          </g>
        ))}
      </g>
      <rect x="70" y="14" width="30" height="30" rx="4" fill={ORANGE} transform="rotate(12 85 29)" />
      <rect x="70" y="14" width="30" height="30" rx="4" fill="none" stroke="#fff" opacity="0.5" transform="rotate(12 85 29)" />
    </>
  );
}

function Bricks({ colours, mortar }: { colours: string[]; mortar: string }) {
  const rows = [0, 1, 2, 3, 4];
  return (
    <>
      <Ground width={44} />
      <rect x="14" y="30" width="92" height="74" rx="4" fill={mortar} />
      {rows.map((row) =>
        [0, 1, 2, 3].map((column) => {
          const shift = row % 2 === 0 ? 0 : -14;
          const x = 16 + column * 30 + shift;
          const start = Math.max(x, 16);
          const end = Math.min(x + 27, 104);
          if (end - start < 6) return null;
          return (
            <rect
              key={`${row}-${column}`}
              x={start}
              y={32 + row * 14.4}
              width={end - start}
              height="12"
              rx="1.5"
              fill={colours[(row + column) % colours.length]}
            />
          );
        }),
      )}
    </>
  );
}

function Pile() {
  return (
    <>
      <Ground width={48} />
      <path d="M12 102 Q34 48 58 44 Q82 46 108 102 Z" fill="#D9B98A" />
      <path d="M12 102 Q34 48 58 44 Q50 70 40 102 Z" fill="#E8CFA6" />
      {[
        [40, 80],
        [62, 70],
        [74, 88],
        [52, 92],
        [86, 94],
        [66, 56],
        [30, 96],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2.4" fill="#A8844F" />
      ))}
      <line x1="82" y1="22" x2="70" y2="62" stroke={ORANGE_DARK} strokeWidth="5" strokeLinecap="round" />
      <path d="M64 58 L78 62 L72 80 Q66 82 62 76 Z" fill={STEEL} />
    </>
  );
}

function Faucet() {
  return (
    <>
      <Ground width={42} />
      <path d="M16 70 L104 70 Q104 102 72 102 L48 102 Q16 102 16 70 Z" fill={PALE} stroke={LINE} strokeWidth="2" />
      <ellipse cx="60" cy="70" rx="44" ry="6" fill={MIST} stroke={LINE} strokeWidth="2" />
      <ellipse cx="60" cy="72" rx="6" ry="2" fill={STEEL} />
      <rect x="74" y="56" width="14" height="10" rx="3" fill={STEEL} />
      <path d="M81 58 L81 32 Q81 20 69 20 L56 20 Q48 20 48 28 L48 34" stroke={STEEL} strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M81 58 L81 32 Q81 20 69 20 L56 20 Q48 20 48 28" stroke={LINE} strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M48 44 Q44 52 48 56 Q52 52 48 44 Z" fill="#7CC3E8" />
      <rect x="86" y="44" width="12" height="5" rx="2.5" fill={STEEL_DARK} />
    </>
  );
}

function Toilet() {
  return (
    <>
      <Ground width={32} />
      <rect x="66" y="22" width="26" height="40" rx="5" fill={PALE} stroke={LINE} strokeWidth="2" />
      <rect x="74" y="27" width="10" height="4" rx="2" fill={STEEL} />
      <path d="M26 60 L92 60 Q92 84 72 90 L72 102 L46 102 L46 90 Q28 82 26 60 Z" fill={PALE} stroke={LINE} strokeWidth="2" />
      <rect x="22" y="54" width="66" height="8" rx="4" fill={MIST} stroke={LINE} strokeWidth="2" />
      <path d="M50 92 L68 92" stroke={LINE} strokeWidth="2" />
    </>
  );
}

function Switches() {
  return (
    <>
      <Ground width={36} />
      <rect x="20" y="30" width="80" height="62" rx="8" fill={PALE} stroke={LINE} strokeWidth="2" />
      {[30, 50].map((x) => (
        <g key={x}>
          <rect x={x} y="42" width="16" height="38" rx="3" fill="#fff" stroke={LINE} strokeWidth="2" />
          <circle cx={x + 8} cy="49" r="2" fill={ORANGE} />
        </g>
      ))}
      <rect x="70" y="42" width="21" height="38" rx="3" fill={MIST} stroke={LINE} strokeWidth="2" />
      <circle cx="80.5" cy="52" r="3" fill={INK} />
      <circle cx="75.5" cy="67" r="2.5" fill={INK} />
      <circle cx="85.5" cy="67" r="2.5" fill={INK} />
    </>
  );
}

function Bulb() {
  return (
    <>
      <Ground width={22} />
      <path d="M60 16 Q88 18 88 46 Q88 60 76 70 L74 78 L46 78 L44 70 Q32 60 32 46 Q32 18 60 16 Z" fill="#FBE3A6" stroke={LINE} strokeWidth="2" />
      <path d="M44 42 Q46 30 56 27" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
      <rect x="46" y="79" width="28" height="6" rx="2" fill={STEEL} />
      <rect x="48" y="87" width="24" height="6" rx="2" fill={STEEL_DARK} />
      <rect x="53" y="95" width="14" height="6" rx="3" fill={INK} />
    </>
  );
}

function Door() {
  return (
    <>
      <Ground width={30} />
      <rect x="32" y="12" width="56" height="94" rx="3" fill="#7A4E2A" />
      <rect x="37" y="17" width="46" height="86" rx="2" fill="#B5844F" />
      <rect x="43" y="23" width="34" height="32" rx="2" fill="#C99A68" stroke="#A0703E" />
      <rect x="43" y="62" width="34" height="34" rx="2" fill="#C99A68" stroke="#A0703E" />
      <circle cx="76" cy="60" r="3.5" fill={ORANGE} />
      <rect x="74" y="58.5" width="8" height="3" rx="1.5" fill={ORANGE} />
    </>
  );
}

function Toolset() {
  return (
    <>
      <Ground width={38} />
      <g transform="rotate(-38 60 62)">
        <rect x="56" y="34" width="9" height="66" rx="4" fill={ORANGE_DARK} />
        <rect x="56" y="78" width="9" height="22" rx="4" fill={INK} />
        <path d="M40 24 L80 24 Q84 24 84 28 L84 34 Q84 38 80 38 L40 38 Q34 38 34 31 Q34 24 40 24 Z" fill={STEEL} />
        <rect x="36" y="26" width="10" height="3" rx="1.5" fill={LINE} />
      </g>
      <g transform="rotate(38 60 62)">
        <rect x="58" y="20" width="5" height="48" rx="2" fill={LINE} />
        <path d="M58 20 L60.5 12 L63 20 Z" fill={STEEL} />
        <rect x="54" y="66" width="13" height="36" rx="6" fill={NAVY} />
        <rect x="58" y="72" width="2" height="24" rx="1" fill="#fff" opacity="0.4" />
      </g>
    </>
  );
}

function Helmet() {
  return (
    <>
      <Ground width={40} />
      <path d="M24 80 Q24 32 60 30 Q96 32 96 80 Z" fill={ORANGE} />
      <path d="M52 31 Q60 29 68 31 L68 80 L52 80 Z" fill="#fff" opacity="0.25" />
      <path d="M34 62 Q36 42 52 36" stroke="#fff" strokeWidth="3" fill="none" opacity="0.5" strokeLinecap="round" />
      <path d="M14 82 Q14 76 22 76 L98 76 Q106 76 106 82 Q106 88 98 88 L22 88 Q14 88 14 82 Z" fill={ORANGE_DARK} />
    </>
  );
}

function Fan() {
  return (
    <>
      <line x1="60" y1="6" x2="60" y2="50" stroke={STEEL} strokeWidth="4" />
      <rect x="52" y="4" width="16" height="6" rx="3" fill={STEEL_DARK} />
      {[0, 120, 240].map((angle) => (
        <ellipse key={angle} cx="60" cy="36" rx="9" ry="22" fill={NAVY} transform={`rotate(${angle + 60} 60 58)`} />
      ))}
      <circle cx="60" cy="58" r="11" fill={ORANGE} />
      <circle cx="60" cy="58" r="4" fill="#fff" opacity="0.7" />
    </>
  );
}

function Camera() {
  return (
    <>
      <rect x="92" y="18" width="10" height="34" rx="3" fill={STEEL_DARK} />
      <path d="M92 36 L74 50" stroke={STEEL} strokeWidth="6" strokeLinecap="round" />
      <g transform="rotate(18 52 60)">
        <rect x="16" y="46" width="70" height="30" rx="8" fill={PALE} stroke={LINE} strokeWidth="2" />
        <path d="M12 44 L86 44 L86 50 L12 50 Q10 47 12 44 Z" fill={MIST} stroke={LINE} />
        <circle cx="24" cy="61" r="11" fill={INK} />
        <circle cx="24" cy="61" r="6" fill={NAVY} />
        <circle cx="21" cy="58" r="2" fill="#fff" opacity="0.8" />
        <circle cx="76" cy="58" r="2.5" fill={ORANGE} />
      </g>
      <Ground width={26} />
    </>
  );
}

function Roof() {
  const ribs = Array.from({ length: 10 }, (_, position) => position);
  return (
    <>
      <Ground width={44} />
      <path d="M12 72 L62 42 L108 62 L58 94 Z" fill={STEEL} />
      {ribs.map((position) => {
        const t = position / 9;
        const x1 = 12 + (58 - 12) * t;
        const y1 = 72 + (94 - 72) * t;
        const x2 = 62 + (108 - 62) * t;
        const y2 = 42 + (62 - 42) * t;
        return (
          <line
            key={position}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={position % 2 === 0 ? LINE : STEEL_DARK}
            strokeWidth="3"
            strokeLinecap="round"
          />
        );
      })}
      <path d="M58 94 L108 62 L108 66 L58 98 Z" fill={STEEL_DARK} />
    </>
  );
}

function Crate() {
  return (
    <>
      <Ground width={38} />
      <path d="M20 44 L60 28 L100 44 L60 60 Z" fill="#E8C9A0" />
      <path d="M20 44 L60 60 L60 104 L20 88 Z" fill="#C99A68" />
      <path d="M60 60 L100 44 L100 88 L60 104 Z" fill="#B5844F" />
      <path d="M40 36 L80 52 L80 60 L40 44 Z" fill={ORANGE} opacity="0.9" />
      <path d="M80 52 L80 96" stroke={ORANGE} strokeWidth="6" opacity="0.9" />
    </>
  );
}

const ART: Record<string, () => ReactNode> = {
  cement: () => <Bag />,
  steel: () => <Bars />,
  plywood: () => <Sheets top="#E8C9A0" side="#C99A68" edge="#B5844F" />,
  laminates_decor: () => <Sheets top={MIST} side={NAVY} edge={INK} />,
  electrical: () => <Coil />,
  plumbing: () => <Pipes />,
  paints: () => <Bucket body={NAVY} swatches={[ORANGE, '#F4C542', '#4FA3C7']} />,
  waterproofing: () => <Bucket body={STEEL_DARK} swatches={['#4FA3C7', MIST, NAVY]} />,
  adhesives: () => <Bucket body={ORANGE_DARK} swatches={['#fff', ORANGE, NAVY]} />,
  tiles: () => <Tiles />,
  walling: () => <Bricks colours={['#C6421B', '#D9573A', '#B83A17']} mortar="#EADCD0" />,
  concrete: () => <Bricks colours={['#AFC0C8', '#9DB0B9', '#C5D4DB']} mortar="#E4ECEF" />,
  aggregates: () => <Pile />,
  kitchen_bath: () => <Faucet />,
  modular_kitchen: () => <Faucet />,
  doors_windows: () => <Door />,
  hardware: () => <Toolset />,
  tools: () => <Toolset />,
  safety: () => <Helmet />,
  fans_appliances: () => <Fan />,
  cctv_networking: () => <Camera />,
  roofing: () => <Roof />,
};

/** A category's slug, or the label a product carries ("Kitchen & Bath"). */
function slugOf(category: string) {
  return ART[category] ? category : (CATEGORY_SLUG[category] ?? '');
}

/** Sub-categories whose category's drawing would be wrong: a tap is not a pipe. */
const SHELF_ART: Record<string, () => ReactNode> = {
  faucets_taps: () => <Faucet />,
  shower_bath_fittings: () => <Faucet />,
  sanitary_ware: () => <Toilet />,
  switches_sockets: () => <Switches />,
  circuit_breakers_dbs: () => <Switches />,
  led_lights_fixtures: () => <Bulb />,
  kitchen_hardware_fittings: () => <Toolset />,
  door_window_hardware: () => <Toolset />,
};

interface MaterialArtProps {
  category: string;
  /** The product's sub-category, when it is known. */
  subcategory?: string | null;
  className?: string;
}

export function MaterialArt({ category, subcategory, className }: MaterialArtProps) {
  const draw = SHELF_ART[subcategory ?? ''] ?? ART[slugOf(category)] ?? (() => <Crate />);
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className={`dark:rounded-xl dark:bg-[#F9F9F9] ${className ?? ''}`} data-testid="material-art">
      {draw()}
    </svg>
  );
}

interface ProductPictureProps {
  src?: string | null;
  /** The product's category, so a missing photo becomes the right drawing. */
  category: string;
  subcategory?: string | null;
  alt?: string;
  className?: string;
  artClassName?: string;
  /** The page's main picture: load it first, not lazily. */
  priority?: boolean;
  /** Both kept sizes and how wide it is drawn, so a sharp screen takes the large one. */
  srcSet?: string;
  sizes?: string;
}

/**
 * A product's photo, or its category's drawing when there is none or it fails
 * to load — never an empty box.
 */
export function ProductPicture({
  src,
  category,
  subcategory,
  alt = '',
  className,
  artClassName,
  priority = false,
  srcSet,
  sizes,
}: ProductPictureProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const image = useRef<HTMLImageElement>(null);

  // A photo that failed before the page hydrated fired its error too early
  // for React to hear; ask the element itself.
  useEffect(() => {
    const element = image.current;
    if (element && src && element.complete && element.naturalWidth === 0) setFailedSrc(src);
  }, [src]);

  if (!src || failedSrc === src) {
    return <MaterialArt category={category} subcategory={subcategory} className={artClassName} />;
  }
  return (
    <img
      ref={image}
      src={src}
      srcSet={srcSet}
      sizes={srcSet && sizes}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}
