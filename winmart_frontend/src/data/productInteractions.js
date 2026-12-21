export const LIQUID_PRESETS = {
  soy_sauce: {
    key: 'soy_sauce',
    label: 'Nước tương',
    deepColor: '#3B1407',
    midColor: '#7A280D',
    rimColor: '#C24A19',
    highlight: 'rgba(255, 214, 170, 0.34)',
    viscosityLabel: 'Sánh nhẹ, ánh đỏ nâu khi soi sáng',
    textureNote: 'Màu nâu hổ phách đậm ở tâm, chuyển đỏ nâu trong ở viền chén.',
  },
  fish_sauce: {
    key: 'fish_sauce',
    label: 'Nước mắm',
    deepColor: '#7C3A06',
    midColor: '#C26A0A',
    rimColor: '#F59E0B',
    highlight: 'rgba(255, 243, 196, 0.42)',
    viscosityLabel: 'Lỏng trong, ánh vàng cánh gián',
    textureNote: 'Trong suốt, vàng hổ phách ấm, không đục cặn.',
  },
  cooking_oil: {
    key: 'cooking_oil',
    label: 'Dầu ăn',
    deepColor: '#B47B06',
    midColor: '#EAB308',
    rimColor: '#FEF08A',
    highlight: 'rgba(255, 255, 255, 0.5)',
    viscosityLabel: 'Trong bóng, độ nhớt cao',
    textureNote: 'Vàng tươi đồng nhất, bắt sáng mạnh trên mặt thoáng.',
  },
  chili_sauce: {
    key: 'chili_sauce',
    label: 'Tương ớt',
    deepColor: '#7F1D1D',
    midColor: '#C81E1E',
    rimColor: '#F87171',
    highlight: 'rgba(255, 228, 230, 0.25)',
    viscosityLabel: 'Sệt mịn, bám thành chén',
    textureNote: 'Đỏ sẫm đồng nhất, ít tách nước.',
  },
};

export const POWDER_PRESETS = {
  wheat_flour: {
    key: 'wheat_flour',
    label: 'Bột mì',
    moundColor: '#FAF5E8',
    shadeColor: '#E5D9BE',
    dustColor: 'rgba(255, 252, 245, 0.85)',
    grainLabel: 'Mịn tơi, trắng ngà tự nhiên',
    textureNote: 'Hạt bột mịn, ít vón cục, dễ rây khi làm bánh hoặc tẩm chiên.',
  },
  corn_starch: {
    key: 'corn_starch',
    label: 'Bột năng / Bột bắp',
    moundColor: '#FFFFFF',
    shadeColor: '#E2E8F0',
    dustColor: 'rgba(255, 255, 255, 0.92)',
    grainLabel: 'Siêu mịn, trắng sáng',
    textureNote: 'Độ mịn cao, tạo độ dẻo hoặc sánh trong khi gia nhiệt.',
  },
  cocoa_powder: {
    key: 'cocoa_powder',
    label: 'Bột cacao / Ngũ cốc',
    moundColor: '#6F432A',
    shadeColor: '#4A2B1A',
    dustColor: 'rgba(139, 94, 60, 0.45)',
    grainLabel: 'Mịn đậm, hơi bám nhẹ',
    textureNote: 'Màu nâu ấm đồng nhất, mùi thơm đặc trưng.',
  },
};

function parseCountFromText(text, fallback = 6) {
  const s = String(text || '').toLowerCase();
  const match =
    s.match(/(\d+)\s*(packs?|gói|cái|chiếc|vỉ|hộp|túi|thanh)/i) ||
    s.match(/x\s*(\d+)/i);
  const n = match ? Number(match[1]) : NaN;
  if (Number.isFinite(n) && n > 0 && n <= 48) return n;
  return fallback;
}

export function resolveLiquidPreset(product) {
  if (product?.LiquidPreset && LIQUID_PRESETS[product.LiquidPreset]) {
    return LIQUID_PRESETS[product.LiquidPreset];
  }
  const name = String(product?.TenSP || '').toLowerCase();
  if (name.includes('nước mắm') || name.includes('mắm')) return LIQUID_PRESETS.fish_sauce;
  if (name.includes('dầu ăn') || name.includes('dầu thực vật')) return LIQUID_PRESETS.cooking_oil;
  if (name.includes('tương ớt') || name.includes('tương cà')) return LIQUID_PRESETS.chili_sauce;
  return LIQUID_PRESETS.soy_sauce;
}

export function resolvePowderPreset(product) {
  if (product?.PowderPreset && POWDER_PRESETS[product.PowderPreset]) {
    return POWDER_PRESETS[product.PowderPreset];
  }
  const name = String(product?.TenSP || '').toLowerCase();
  if (name.includes('cacao') || name.includes('ca cao') || name.includes('socola')) {
    return POWDER_PRESETS.cocoa_powder;
  }
  if (name.includes('năng') || name.includes('bắp') || name.includes('gạo')) {
    return POWDER_PRESETS.corn_starch;
  }
  return POWDER_PRESETS.wheat_flour;
}

export function resolveInteractionConfig(product) {
  const name = String(product?.TenSP || '').toLowerCase();
  const cat = String(product?.TenLoai || '').toLowerCase();
  const unit = String(product?.DonVi || '').toLowerCase();

  // 1. Nhóm bột -> đổ bột ra chén/khay
  if (
    name.startsWith('bột ') ||
    name.includes('bột mì') ||
    name.includes('bột năng') ||
    name.includes('bột bắp') ||
    name.includes('bột chiên') ||
    cat.includes('bột')
  ) {
    return {
      kind: 'powder_pour',
      outerLabel: 'Túi bột nguyên',
      powderPreset: resolvePowderPreset(product),
      textureImage: product?.TextureImage || '',
    };
  }

  // 2. Nhóm chất lỏng / nước chấm -> nghiêng chai rót ra chén
  if (
    name.includes('nước tương') ||
    name.includes('nước mắm') ||
    name.includes('dầu ăn') ||
    name.includes('tương ớt') ||
    name.includes('giấm') ||
    unit.includes('chai') ||
    cat.includes('gia vị')
  ) {
    return {
      kind: 'liquid_pour',
      outerLabel: 'Chai nguyên seal',
      liquidPreset: resolveLiquidPreset(product),
      textureImage: product?.TextureImage || '',
    };
  }

  // 3. Nhóm bánh / snack nhiều gói -> bóc gói nhỏ
  const packCount =
    Number(product?.PackCount) > 0
      ? Number(product.PackCount)
      : parseCountFromText(`${product?.TenSP || ''} ${product?.QuyCach || ''}`, 6);

  const piecesPerPack =
    Number(product?.PiecesPerPack) > 0
      ? Number(product.PiecesPerPack)
      : name.includes('custas')
      ? 1
      : 2;

  return {
    kind: 'snack_packs',
    outerLabel: 'Bao bì nguyên',
    packCount,
    piecesPerPack,
    textureImage: product?.TextureImage || '',
  };
}