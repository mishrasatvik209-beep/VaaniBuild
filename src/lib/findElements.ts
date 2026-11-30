import { SceneElement, SceneElementType } from '../types/studio';

export interface FindMatchResult {
  matchedIds: string[];
  matchedElements: SceneElement[];
  matchLabel: string;
  isExplicitFind: boolean;
  isClearFind: boolean;
}

const CLEAR_FIND_PATTERN =
  /\b(clear find|clear highlight|clear selection|unhighlight|deselect|reset highlight|highlight hatao|selection hatao)\b/i;

const EXPLICIT_FIND_PATTERN =
  /\b(find|locate|highlight|search|where is|where are|show me the|show all|point out|spot|dhundho|khojo|dhoondho|kahan hai|kidhar hai|dikhao)\b/i;

const TYPE_ALIASES: Array<{
  pattern: RegExp;
  label: string;
  match: (el: SceneElement) => boolean;
}> = [
  {
    pattern: /\b(wall|walls|diwar|diwaron)\b/i,
    label: 'walls',
    match: (el) => el.type === 'wall_with_window' || /\bwall\b/i.test(`${el.label} ${el.id}`),
  },
  {
    pattern: /\b(column|columns|pillar|pillars|stambh|stanchion|stanchions|pier|piers|pylon|pylons|post|posts)\b/i,
    label: 'columns & piers',
    match: (el) => el.type === 'column' || /\b(column|pillar|pier|pylon|stanchion)\b/i.test(el.label),
  },
  {
    pattern: /\b(truss|trusses)\b/i,
    label: 'trusses',
    match: (el) => el.type === 'truss' || /\btruss\b/i.test(el.label),
  },
  {
    pattern: /\b(ibeam|i-beam|i beam|beam|beams|girder|girders)\b/i,
    label: 'beams & girders',
    match: (el) => el.type === 'ibeam' || /\b(beam|girder)\b/i.test(el.label),
  },
  {
    pattern: /\b(footing|footings|foundation|foundations|pad|pads)\b/i,
    label: 'foundation footings',
    match: (el) => el.type === 'foundation_footing' || /\b(footing|foundation)\b/i.test(el.label),
  },
  {
    pattern: /\b(cable|cables|stay|stays|wire|wires)\b/i,
    label: 'stay cables',
    match: (el) => el.type === 'cable_stay' || /\b(cable|stay)\b/i.test(el.label),
  },
  {
    pattern: /\b(roof|roofs|canopy|canopies|chhat|chajja|overhang|overhangs|eave|eaves|dome|gumbad)\b/i,
    label: 'roofs & canopies',
    match: (el) =>
      el.type === 'roof_pitched' ||
      /\b(roof|canopy|chhat|chajja|overhang|eave|dome)\b/i.test(`${el.label} ${el.id}`),
  },
  {
    pattern: /\b(stair|stairs|staircase|step|steps|seedhi|ramp)\b/i,
    label: 'stairs & steps',
    match: (el) => el.type === 'stairs' || /\b(stair|step|ramp)\b/i.test(el.label),
  },
  {
    pattern: /\b(water|pool|pond|channel|paani|kund|baori)\b/i,
    label: 'water features',
    match: (el) => el.type === 'water' || el.materialClass === 'water' || /\b(water|pool|pond)\b/i.test(el.label),
  },
  {
    pattern: /\b(tree|trees|ped|plant|plants|neem|gulmohar|shrub)\b/i,
    label: 'trees & landscaping',
    match: (el) => el.type === 'tree' || /\b(tree|neem|gulmohar|plant)\b/i.test(el.label),
  },
  {
    pattern: /\b(arch|arches|portal|portals|threshold)\b/i,
    label: 'arches & portals',
    match: (el) => el.type === 'arch' || /\b(arch|portal|threshold)\b/i.test(el.label),
  },
  {
    pattern: /\b(window|windows|khidki|clerestory)\b/i,
    label: 'windowed walls',
    match: (el) =>
      el.type === 'wall_with_window' ||
      Boolean(el.isGlass) ||
      /\b(window|clerestory|glazing)\b/i.test(el.label),
  },
  {
    pattern: /\b(glass|glazing|screen|screens|partition|partitions|jaali)\b/i,
    label: 'glass & screens',
    match: (el) =>
      Boolean(el.isGlass) ||
      el.materialClass === 'glass' ||
      /\b(glass|screen|partition|jaali)\b/i.test(el.label),
  },
  {
    pattern: /\b(plinth|slab|slabs|deck|decks|platform|platforms|floor|chabutra|base)\b/i,
    label: 'slabs & decks',
    match: (el) =>
      (el.type === 'box' || el.type === 'plane') &&
      /\b(plinth|slab|deck|platform|floor|base)\b/i.test(`${el.label} ${el.id}`),
  },
  {
    pattern: /\b(box|boxes|block|blocks)\b/i,
    label: 'box volumes',
    match: (el) => el.type === 'box',
  },
  {
    pattern: /\b(cylinder|cylinders)\b/i,
    label: 'cylinders',
    match: (el) => el.type === 'cylinder',
  },
  {
    pattern: /\b(sphere|spheres)\b/i,
    label: 'spheres',
    match: (el) => el.type === 'sphere',
  },
  {
    pattern: /\b(cone|cones)\b/i,
    label: 'cones',
    match: (el) => el.type === 'cone',
  },
];

const COMPASS_MODIFIERS: Array<{ pattern: RegExp; label: string; test: (el: SceneElement) => boolean }> = [
  {
    pattern: /\b(north|back|rear|piche)\b/i,
    label: 'north',
    test: (el) => /\b(north|nw|ne|back)\b/i.test(`${el.id} ${el.label}`) || el.position[2] < -1.5,
  },
  {
    pattern: /\b(south|front|samne)\b/i,
    label: 'south',
    test: (el) => /\b(south|sw|se|sc|front)\b/i.test(`${el.id} ${el.label}`) || el.position[2] > 1.5,
  },
  {
    pattern: /\b(east|right)\b/i,
    label: 'east',
    test: (el) => /\b(east|ne|se|right)\b/i.test(`${el.id} ${el.label}`) || el.position[0] > 1.5,
  },
  {
    pattern: /\b(west|left)\b/i,
    label: 'west',
    test: (el) => /\b(west|nw|sw|left)\b/i.test(`${el.id} ${el.label}`) || el.position[0] < -1.5,
  },
];

const MATERIAL_MODIFIERS: Array<{ pattern: RegExp; mat: NonNullable<SceneElement['materialClass']> }> = [
  { pattern: /\b(steel|iron|metal)\b/i, mat: 'steel' },
  { pattern: /\b(concrete|rcc|cement)\b/i, mat: 'concrete' },
  { pattern: /\b(timber|wood|wooden|teak)\b/i, mat: 'timber' },
  { pattern: /\b(bamboo|baans)\b/i, mat: 'bamboo' },
  { pattern: /\b(brick|terracotta)\b/i, mat: 'brick' },
  { pattern: /\b(glass|glazed)\b/i, mat: 'glass' },
  { pattern: /\b(stone|sandstone|granite|marble)\b/i, mat: 'stone' },
  { pattern: /\b(aluminum|aluminium)\b/i, mat: 'aluminum' },
];

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'find',
  'locate',
  'highlight',
  'search',
  'show',
  'where',
  'are',
  'all',
  'please',
  'karo',
  'dikhao',
  'kahan',
  'hai',
  'hain',
  'me',
  'my',
  'scene',
  'model',
  'element',
  'elements',
  'part',
  'parts',
  'make',
  'add',
  'move',
  'change',
  'delete',
  'remove',
  'set',
  'create',
  'build',
  'design',
]);

function normalizeType(type: SceneElementType): string {
  return type.replace(/_/g, ' ');
}

export function findMatchingElements(
  query: string,
  elements: SceneElement[],
): FindMatchResult {
  const clean = query.trim();
  const isExplicitFind = EXPLICIT_FIND_PATTERN.test(clean);
  const isClearFind = CLEAR_FIND_PATTERN.test(clean);

  if (!clean || elements.length === 0 || isClearFind) {
    return {
      matchedIds: [],
      matchedElements: [],
      matchLabel: '',
      isExplicitFind,
      isClearFind,
    };
  }

  // Strip leading find verbs for cleaner phrase matching
  const stripped = clean
    .replace(
      /^(please\s+)?(can you\s+)?(find|locate|highlight|search|show me|show all|show|where is|where are|point out|spot)\s+(all\s+|the\s+|every\s+)?/i,
      '',
    )
    .trim();
  const effectiveText = stripped || clean;
  const lowerEffective = effectiveText.toLowerCase();

  // 1. Direct label or ID substring match (strongest signal when user names a specific element, e.g. "worktable", "North Terracotta Wall")
  const directMatches = elements.filter((el) => {
    const labelLower = el.label.toLowerCase();
    const idLower = el.id.toLowerCase().replace(/[-_]/g, ' ');
    return (
      lowerEffective.length >= 3 &&
      (labelLower.includes(lowerEffective) ||
        idLower.includes(lowerEffective) ||
        (labelLower.length >= 4 && lowerEffective.includes(labelLower)))
    );
  });
  if (directMatches.length > 0) {
    return {
      matchedIds: directMatches.map((e) => e.id),
      matchedElements: directMatches,
      matchLabel:
        directMatches.length === 1
          ? directMatches[0].label
          : `${directMatches.length} matching "${effectiveText}"`,
      isExplicitFind,
      isClearFind: false,
    };
  }

  // 2. Type alias matching + optional compass & material qualifiers
  const activeCompass = COMPASS_MODIFIERS.filter((c) => c.pattern.test(clean));
  const activeMaterial = MATERIAL_MODIFIERS.find((m) => m.pattern.test(clean));

  const matchedByType = new Map<string, SceneElement>();
  const matchedLabels: string[] = [];

  for (const alias of TYPE_ALIASES) {
    if (alias.pattern.test(clean)) {
      let candidates = elements.filter(alias.match);
      if (activeCompass.length > 0) {
        const compassFiltered = candidates.filter((el) =>
          activeCompass.some((c) => c.test(el)),
        );
        if (compassFiltered.length > 0) {
          candidates = compassFiltered;
        }
      }
      if (activeMaterial) {
        const matFiltered = candidates.filter(
          (el) =>
            el.materialClass === activeMaterial.mat ||
            el.label.toLowerCase().includes(activeMaterial.mat),
        );
        if (matFiltered.length > 0) {
          candidates = matFiltered;
        }
      }
      if (candidates.length > 0) {
        matchedLabels.push(
          activeCompass.length > 0
            ? `${activeCompass.map((c) => c.label).join('/')} ${alias.label}`
            : alias.label,
        );
        for (const el of candidates) {
          matchedByType.set(el.id, el);
        }
      }
    }
  }

  if (matchedByType.size > 0) {
    const matchedElements = Array.from(matchedByType.values());
    return {
      matchedIds: matchedElements.map((e) => e.id),
      matchedElements,
      matchLabel: matchedLabels.join(', '),
      isExplicitFind,
      isClearFind: false,
    };
  }

  // 3. Token overlap against element id, label, engineeringSpec, and normalized type
  const tokens = lowerEffective
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !STOP_WORDS.has(tok));

  if (tokens.length > 0) {
    const scored = elements
      .map((el) => {
        const hay = `${el.id} ${el.label} ${normalizeType(el.type)} ${el.materialClass || ''} ${el.engineeringSpec || ''}`.toLowerCase();
        const score = tokens.reduce((acc, tok) => (hay.includes(tok) ? acc + 1 : acc), 0);
        return { el, score };
      })
      .filter((item) => item.score > 0);

    if (scored.length > 0) {
      const maxScore = Math.max(...scored.map((s) => s.score));
      const best = scored.filter((s) => s.score === maxScore).map((s) => s.el);
      return {
        matchedIds: best.map((e) => e.id),
        matchedElements: best,
        matchLabel: best.length === 1 ? best[0].label : tokens.join(' '),
        isExplicitFind,
        isClearFind: false,
      };
    }
  }

  // 4. Material-only explicit find (e.g. "find all timber elements", "find concrete")
  if (isExplicitFind && activeMaterial) {
    const matMatches = elements.filter(
      (el) =>
        el.materialClass === activeMaterial.mat ||
        el.label.toLowerCase().includes(activeMaterial.mat),
    );
    if (matMatches.length > 0) {
      return {
        matchedIds: matMatches.map((e) => e.id),
        matchedElements: matMatches,
        matchLabel: `${activeMaterial.mat} elements`,
        isExplicitFind,
        isClearFind: false,
      };
    }
  }

  return {
    matchedIds: [],
    matchedElements: [],
    matchLabel: effectiveText,
    isExplicitFind,
    isClearFind: false,
  };
}
