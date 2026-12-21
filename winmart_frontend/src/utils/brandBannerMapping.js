export const DEFAULT_BRAND_IMAGE = '/images/brands/default-brand.png';
export const DEFAULT_BANNER_IMAGE = '/images/banners/category-banner-omc-hth-2-20261208073934.jpg';

export const BRAND_PROFILES = {
  ACECOOK: {
    brandId: 'ACECOOK',
    name: 'Acecook',
    logo: '/images/brands/acecook.png',
    banner: '/images/banners/banner-omachi.jpg',
    keywords: ['hao hao', 'mi goi', 'pho ga', 'bun', 'hu tieu', 'acecook'],
  },
  VINAMILK: {
    brandId: 'VINAMILK',
    name: 'Vinamilk',
    logo: '/images/brands/default-brand.png',
    banner: DEFAULT_BANNER_IMAGE,
    keywords: ['vinamilk', 'sua tuoi', 'sua chua', 'sua dac'],
  },
  WINECO: {
    brandId: 'WINECO',
    name: 'WinEco',
    logo: '/images/brands/default-brand.png',
    banner: DEFAULT_BANNER_IMAGE,
    keywords: ['wineco', 'rau', 'cai', 'cu', 'qua', 'trai cay'],
  },
  MEATDELI: {
    brandId: 'MEATDELI',
    name: 'MeatDeli',
    logo: '/images/brands/default-brand.png',
    banner: '/images/banners/homepage-meatdeli-category-banner-944-x-300-20260203213906.png',
    keywords: ['meatdeli', 'thit heo', 'thit bo', 'thit tuoi'],
  },
  HEINEKEN: {
    brandId: 'HEINEKEN',
    name: 'Heineken',
    logo: '/images/brands/default-brand.png',
    banner: '/images/banners/944x300-heineken-20261207043136.png',
    keywords: ['heineken', 'bia', 'tiger', 'larue'],
  },
  SENSODYNE: {
    brandId: 'SENSODYNE',
    name: 'Sensodyne',
    logo: '/images/brands/default-brand.png',
    banner: '/images/banners/sensodyse-cat-banner-20260930094238.jpg',
    keywords: ['sensodyne', 'kem danh rang', 'ban chai'],
  },
};

const foldText = (s = '') =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

export function resolveProductBrandAndBanner(product = {}) {
  const explicitBrand = String(
    product.MaNCC ?? product.mancc ?? product.BrandId ?? product.brandId ?? ''
  )
    .trim()
    .toUpperCase();

  if (BRAND_PROFILES[explicitBrand]) {
    const profile = BRAND_PROFILES[explicitBrand];
    return {
      brandId: profile.brandId,
      brandName: profile.name,
      brandLogo: product.HinhAnhBrand || profile.logo || DEFAULT_BRAND_IMAGE,
      bannerUrl: product.BannerUrl || profile.banner || DEFAULT_BANNER_IMAGE,
    };
  }

  const hay = foldText(`${product.TenSP ?? ''} ${product.TenLoai ?? ''} ${product.TenNCC ?? ''}`);
  for (const profile of Object.values(BRAND_PROFILES)) {
    if (profile.keywords.some((kw) => hay.includes(kw))) {
      return {
        brandId: profile.brandId,
        brandName: profile.name,
        brandLogo: product.HinhAnhBrand || profile.logo || DEFAULT_BRAND_IMAGE,
        bannerUrl: product.BannerUrl || profile.banner || DEFAULT_BANNER_IMAGE,
      };
    }
  }

  return {
    brandId: explicitBrand || 'OTHER',
    brandName: product.TenNCC || 'WinMart',
    brandLogo: product.HinhAnhBrand || DEFAULT_BRAND_IMAGE,
    bannerUrl: product.BannerUrl || DEFAULT_BANNER_IMAGE,
  };
}