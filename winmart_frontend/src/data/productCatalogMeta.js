const custas = {
  match: /custas/i,
  productType: 'multi_pack_snack',
  brand: 'Orion',
  packaging: {
    outerType: 'box',
    packCount: 12,
    piecesPerPack: 1,
    unitLabel: 'gói',
    sourceNote: 'Hộp 12 gói 276g',
    verified: true,
  },
  shapeSpec: { outerShape: 'box', innerPackShape: 'foil_pillow', itemShape: 'sponge_cake' },
  visualSpec: { innerItemType: 'cake', hasCreamFilling: true, fillingColorHex: '#F6CF5B' },
};

const chocoPie = {
  match: /choco.?pie/i,
  productType: 'multi_pack_snack',
  brand: 'Orion',
  packaging: {
    outerType: 'box',
    packCount: 12,
    piecesPerPack: 1,
    unitLabel: 'cái',
    sourceNote: 'Hộp 12 cái 396g',
    verified: true,
  },
  shapeSpec: { outerShape: 'box', innerPackShape: 'foil_pillow', itemShape: 'choco_pie' },
  visualSpec: { innerItemType: 'pie', hasCreamFilling: true, fillingColorHex: '#FFF8EE' },
};

const ichiMeta = {
  match: /ichi/i,
  productType: 'single_pack_snack',
  brand: 'Kameda',
  packaging: {
    outerType: 'bag',
    packCount: 1,
    piecesPerPack: null,
    unitLabel: 'gói',
    sourceNote: 'Gói 180g',
    verified: true,
  },
  shapeSpec: { outerShape: 'pillow_bag', innerPackShape: 'foil_pillow', itemShape: 'rice_cracker_round' },
  visualSpec: { innerItemType: 'rice_cracker', hasCreamFilling: false, fillingColorHex: '#E88B25' },
};

export const BY_BARCODE = {};
export const BY_MASP = {
  SP007: custas,
  SP011: ichiMeta,
  SP005: chocoPie,
  SP039: {
    match: /bột mì/i,
    productType: 'powder_pour',
    brand: 'Meizan',
    packaging: {
      outerType: 'bag',
      packCount: 1,
      unitLabel: 'túi',
      sourceNote: 'Gói 1kg',
      verified: true,
    },
    shapeSpec: { outerShape: 'bag', innerPackShape: 'none', itemShape: 'powder' },
    visualSpec: { powderColorHex: '#F7F0DC', shadeHex: '#DDD0B0', fineness: 0.8, moundStyle: 'cone' },
  },
};

const liquid = (colorHex, rimHex, opacity, viscosity) => ({
  colorHex,
  rimHex,
  opacity,
  viscosity,
  bowlType: 'ceramic',
});

const LIQUIDS = [
  [/(?:^|\s)(nước mắm|mắm|fish sauce)(?:\s|$)/i, liquid('#B45F08', '#F2B134', 0.85, 'thin')],
  [/(?:^|\s)(nước tương|nuoc tuong|soy sauce)(?:\s|$)/i, liquid('#3B1406', '#A8431A', 0.95, 'thin')],
  [
    /(?:^|\s)(dầu (?:ăn|đậu|thực vật|hướng dương|ô ?liu|gạo|mè)|dấu đậu nành|oil|olive oil)(?:\s|$)/i,
    liquid('#E3A90B', '#FBE58A', 0.7, 'medium'),
  ],
  [/(?:^|\s)(tương (?:ớt|cà)|chili sauce|tomato sauce|ketchup)(?:\s|$)/i, liquid('#B91C1C', '#EF6A55', 1, 'thick')],
  [/(?:^|\s)(giấm|vinegar)(?:\s|$)/i, liquid('#E8E0C0', '#FFFBEA', 0.45, 'thin')],
];

const POWDERS = [
  [/(?:^|\s)bột (?:ca ?cao|cacao)|cocoa/i, ['#70442B', '#4A2B1A', 0.9]],
  [/(?:^|\s)bột (?:năng|bắp|ngô)|starch/i, ['#FFFFFF', '#DDE3EA', 0.95]],
  [/(?:^|\s)bột (?:mì|gạo|chiên|nếp)|flour/i, ['#F7F0DC', '#DDD0B0', 0.7]],
];

export function parsePackCount(text) {
  const s = String(text || '').normalize('NFC');
  const m =
    s.match(/(\d+)\s*(?:packs?|pcs|gói|cái|chiếc|thanh|lon|chai)(?!\p{L})/iu) ||
    s.match(/(?:^|[\s(])x\s?(\d+)(?![\d.,]|\s*(?:g|gr|kg|ml|l)(?!\p{L}))/iu);
  const n = m ? Number(m[1]) : 0;
  return n > 0 && n <= 100 ? n : null;
}

export function resolveProductMeta(product = {}) {
  const name = String(product.TenSP || '').normalize('NFC').trim();
  const cat = String(product.TenLoai || '').normalize('NFC');
  const unit = String(product.DonVi || '').toLowerCase();
  const key = product.Barcode || product.MaVach || product.MaSP;

  let exact = BY_BARCODE[key] || BY_MASP[product.MaSP];
  if (exact?.match && !exact.match.test(name)) exact = null;
  if (!exact && custas.match.test(name) && /276\s?g/i.test(name)) exact = custas;
  if (
    !exact &&
    (/sp011/i.test(String(key || '')) ||
      (ichiMeta.match.test(name) && /kameda|180\s?g/i.test(name)))
  ) {
    exact = ichiMeta;
  }

  const dbCount = parsePackCount(product.QuyCach) ?? parsePackCount(name);
  let productType = 'single_pack_snack';
  let visualSpec = { innerItemType: 'generic' };

  const l = LIQUIDS.find(([re]) => re.test(`${name} ${cat}`));
  const p = POWDERS.find(([re]) => re.test(`${name} ${cat}`));
  const isDrink =
    /(nước|sữa|trà|bia|cola|sprite|pepsi|revive|sting|aquafina|lavie|water|milk|tea|soda|drink|beverage)/i.test(
      `${name} ${cat}`
    );
  const isMultiContainer =
    /(thùng|lốc|pack|packs|hộp|box)/i.test(`${name} ${cat} ${product.QuyCach || ''}`) &&
    !isDrink;
  const snack =
    !isDrink &&
    /(thùng .*(mì|phở)|bịch .*bánh|hộp .*bánh|bánh|snack|crackers?|cookies?|biscuits?|pie|wafer|kẹo|candy|chocolate)/i.test(
      `${name} ${cat}`
    );

  if (p) {
    productType = 'powder_pour';
    const [c, sh, f] = p[1];
    visualSpec = { powderColorHex: c, shadeHex: sh, fineness: f, moundStyle: 'cone' };
  } else if (l) {
    productType = 'liquid_pour';
    visualSpec = l[1];
  } else if (isDrink) {
    productType = 'liquid_pour';
    const isDark = /(cola|coffee|cà phê|trà|tea|beer|bia)/i.test(`${name} ${cat}`);
    const isMilk = /(sữa|milk|yogurt|sữa chua)/i.test(`${name} ${cat}`);
    visualSpec = isMilk
      ? liquid('#F9FAFB', '#E5E7EB', 0.92, 'medium')
      : isDark
      ? liquid('#4A2511', '#92400E', 0.88, 'thin')
      : liquid('#F59E0B', '#FDE68A', 0.65, 'thin');
  } else if (snack || isMultiContainer) {
    if ((dbCount && dbCount > 1) || isMultiContainer) {
      productType = 'multi_pack_snack';
    } else {
      productType = 'single_pack_snack';
    }
    visualSpec = {
      innerItemType: /mì|phở|noodle/i.test(name)
        ? 'noodle'
        : /pie|choco/i.test(name)
        ? 'pie'
        : /custas|bông lan|cake/i.test(name)
        ? 'cake'
        : 'generic',
    };
  } else {
    productType = 'single_pack_snack';
    visualSpec = { innerItemType: 'generic' };
  }

  const resolvedType = exact?.productType || productType;
  const packCount =
    exact?.packaging?.packCount ??
    (resolvedType === 'multi_pack_snack'
      ? dbCount || 6
      : 1);

  const unitLabel =
    exact?.packaging?.unitLabel ||
    unit ||
    (resolvedType === 'powder_pour'
      ? 'túi'
      : resolvedType === 'liquid_pour'
      ? 'chai'
      : 'gói');

  return {
    brand: exact?.brand || product.ThuongHieu || 'WinMart',
    productType: resolvedType,
    shapeSpec: exact?.shapeSpec || {
      outerShape: 'generic',
      innerPackShape: 'foil_pillow',
      itemShape: 'generic',
    },
    visualSpec: exact?.visualSpec || visualSpec,
    packaging: {
      outerType: 'generic',
      piecesPerPack: null,
      unitLabel,
      ...exact?.packaging,
      packCount,
      sourceNote:
        exact?.packaging?.sourceNote ||
        product.QuyCach ||
        `Chế độ mô phỏng chung (${packCount} ${unitLabel})`,
      verified: true,
      autoReady: true,
    },
    assets: {
      outerImage: product.HinhAnh || '',
      innerPackImage: exact?.assets?.innerPackImage || product.InnerPackImage || '',
      itemTextureImage: exact?.assets?.itemTextureImage || product.TextureImage || '',
    },
  };
}