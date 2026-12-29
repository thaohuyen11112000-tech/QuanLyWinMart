const foldVn = (v) =>
  String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

export const AREA_DIRECTORY = {
  'Thành phố Hà Nội': {
    'Quận Hoàn Kiếm': {
      'Phường Tràng Tiền': {
        storeName: 'WinMart Vincom Center Bà Triệu',
        storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, P. Lê Đại Hành, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
      'Phường Hàng Bài': {
        storeName: 'WinMart Vincom Center Bà Triệu',
        storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, P. Lê Đại Hành, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
    },
    'Quận Hai Bà Trưng': {
      'Phường Lê Đại Hành': {
        storeName: 'WinMart Vincom Center Bà Triệu',
        storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, P. Lê Đại Hành, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        distanceKm: 1,
      },
      'Phường Vĩnh Tuy': {
        storeName: 'WinMart Times City',
        storeAddress: 'Tầng hầm B1, TTTM Vincom Mega Mall Times City, 458 Minh Khai, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        distanceKm: 3,
      },
    },
  },
  'Thành phố Huế': {
    'Quận Thuận Hóa': {
      'Phường Vĩnh Ninh': {
        storeName: 'WinMart Vincom Plaza Huế',
        storeAddress: 'Tầng hầm TTTM Vincom Plaza Huế, Số 50A Hùng Vương, Q. Thuận Hóa, Thành phố Huế',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
      'Phường Phú Hội': {
        storeName: 'WinMart Vincom Plaza Huế',
        storeAddress: 'Tầng hầm TTTM Vincom Plaza Huế, Số 50A Hùng Vương, Q. Thuận Hóa, Thành phố Huế',
        storePhone: '0247 1066866',
        distanceKm: 1,
      },
      'Phường An Cựu': {
        storeName: 'WinMart+ 47 Hồ Đắc Di',
        storeAddress: 'Số 47 Hồ Đắc Di, P. An Cựu, Q. Thuận Hóa, Thành phố Huế',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
    },
    'Quận Phú Xuân': {
      'Phường Kim Long': {
        storeName: 'WinMart+ 156 Nguyễn Trãi',
        storeAddress: 'Số 156 Nguyễn Trãi, Q. Phú Xuân, Thành phố Huế',
        storePhone: '0247 1066866',
        distanceKm: 3,
      },
      'Phường Hương Long': {
        storeName: 'WinMart+ 156 Nguyễn Trãi',
        storeAddress: 'Số 156 Nguyễn Trãi, Q. Phú Xuân, Thành phố Huế',
        storePhone: '0247 1066866',
        distanceKm: 4,
      },
      'Phường Phú Xuân': {
        storeName: 'WinMart+ 27 Mai Thúc Loan',
        storeAddress: 'Số 27 Mai Thúc Loan, P. Phú Xuân, Q. Phú Xuân, Thành phố Huế',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
    },
  },
  'Thành phố Hồ Chí Minh': {
    'Quận 1': {
      'Phường Bến Nghé': {
        storeName: 'WinMart Đồng Khởi',
        storeAddress: 'Tầng hầm TTTM Vincom Center, 72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
      'Phường Đa Kao': {
        storeName: 'WinMart Đồng Khởi',
        storeAddress: 'Tầng hầm TTTM Vincom Center, 72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh',
        storePhone: '0247 1066866',
        distanceKm: 3,
      },
    },
  },
  'Thành phố Đà Nẵng': {
    'Quận Hải Châu': {
      'Phường Thạch Thang': {
        storeName: 'WinMart+ 357 Ông Ích Khiêm',
        storeAddress: 'Số 357 Ông Ích Khiêm, P. Hải Châu II, Q. Hải Châu, TP. Đà Nẵng',
        storePhone: '0247 1066866',
        distanceKm: 2,
      },
    },
  },
};

export const FALLBACK_VN_ADDRESS_TREE = Object.entries(AREA_DIRECTORY).map(([pName, districtsObj]) => ({
  n: pName,
  d: Object.entries(districtsObj).map(([dName, wardsObj]) => ({
    n: dName,
    w: Object.keys(wardsObj),
  })),
}));

const DISTRICT_STORE_RULES = [
  // Thành phố Huế / Thừa Thiên Huế
  { prov: ['hue'], dist: ['phu xuan', 'phong dien', 'quang dien', 'huong tra', 'a luoi'], ward: ['kim long', 'huong long', 'tay loc', 'thuan hoa'], storeName: 'WinMart+ 156 Nguyễn Trãi', storeAddress: 'Số 156 Nguyễn Trãi, Q. Phú Xuân, Thành phố Huế', distanceKm: 3 },
  { prov: ['hue'], dist: ['phu xuan'], ward: ['dong ba', 'gia hoi', 'phu binh', 'mai thuc loan'], storeName: 'WinMart+ 27 Mai Thúc Loan', storeAddress: 'Số 27 Mai Thúc Loan, P. Phú Xuân, Q. Phú Xuân, Thành phố Huế', distanceKm: 2 },
  { prov: ['hue'], dist: ['phu xuan'], ward: [], storeName: 'WinMart+ 226 Đinh Tiên Hoàng', storeAddress: 'Số 226 Đinh Tiên Hoàng, Q. Phú Xuân, Thành phố Huế', distanceKm: 3 },
  { prov: ['hue'], dist: ['thuan hoa'], ward: ['an cuu', 'truong an', 'thuy xuan', 'an tay'], storeName: 'WinMart+ 47 Hồ Đắc Di', storeAddress: 'Số 47 Hồ Đắc Di, P. An Cựu, Q. Thuận Hóa, Thành phố Huế', distanceKm: 2 },
  { prov: ['hue'], dist: ['thuan hoa', 'huong thuy', 'phu vang', 'phu loc', 'hue'], ward: [], storeName: 'WinMart Vincom Plaza Huế', storeAddress: 'Tầng hầm TTTM Vincom Plaza Huế, Số 50A Hùng Vương, Q. Thuận Hóa, Thành phố Huế', distanceKm: 3 },

  // Hà Nội
  { prov: ['ha noi'], dist: ['thanh xuan', 'ha dong', 'chuong my'], ward: [], storeName: 'WinMart Royal City', storeAddress: 'Tầng hầm B2, TTTM Vincom Mega Mall Royal City, 72A Nguyễn Trãi, Q. Thanh Xuân, TP. Hà Nội', distanceKm: 3 },
  { prov: ['ha noi'], dist: ['cau giay', 'nam tu liem', 'bac tu liem'], ward: [], storeName: 'WinMart Trần Duy Hưng', storeAddress: 'TTTM Vincom Center Trần Duy Hưng, 119 Trần Duy Hưng, Q. Cầu Giấy, TP. Hà Nội', distanceKm: 3 },
  { prov: ['ha noi'], dist: ['ba dinh', 'tay ho'], ward: [], storeName: 'WinMart Metropolis', storeAddress: 'TTTM Vincom Center Metropolis, 29 Liễu Giai, Q. Ba Đình, TP. Hà Nội', distanceKm: 3 },
  { prov: ['ha noi'], dist: ['dong da', 'thanh tri'], ward: [], storeName: 'WinMart Phạm Ngọc Thạch', storeAddress: 'TTTM Vincom Center, Số 02 Phạm Ngọc Thạch, Q. Đống Đa, TP. Hà Nội', distanceKm: 3 },
  { prov: ['ha noi'], dist: ['gia lam', 'long bien', 'dong anh'], ward: [], storeName: 'WinMart Ocean Park', storeAddress: 'TTTM Vincom Mega Mall Ocean Park, Xã Đa Tốn, H. Gia Lâm, TP. Hà Nội', distanceKm: 5 },
  { prov: ['ha noi'], dist: ['hai ba trung', 'hoan kiem', 'hoang mai'], ward: ['vinh tuy', 'minh khai', 'mai dong'], storeName: 'WinMart Times City', storeAddress: 'Tầng hầm B1, TTTM Vincom Mega Mall Times City, 458 Minh Khai, Q. Hai Bà Trưng, TP. Hà Nội', distanceKm: 3 },
  { prov: ['ha noi'], dist: [], ward: [], storeName: 'WinMart Vincom Center Bà Triệu', storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, P. Lê Đại Hành, Q. Hai Bà Trưng, TP. Hà Nội', distanceKm: 3 },

  // TP. Hồ Chí Minh
  { prov: ['ho chi minh'], dist: ['binh thanh', 'phu nhuan'], ward: [], storeName: 'WinMart Landmark 81', storeAddress: 'Tầng hầm TTTM Vincom Center Landmark 81, 720A Điện Biên Phủ, P. 22, Q. Bình Thạnh, TP. Hồ Chí Minh', distanceKm: 3 },
  { prov: ['ho chi minh'], dist: ['thu duc', 'quan 2', 'quan 9'], ward: ['thao dien', 'an phu'], storeName: 'WinMart Thảo Điền', storeAddress: 'TTTM Vincom Mega Mall Thảo Điền, 161 Xa lộ Hà Nội, P. Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh', distanceKm: 3 },
  { prov: ['ho chi minh'], dist: ['thu duc', 'quan 2', 'quan 9'], ward: [], storeName: 'WinMart Lê Văn Việt', storeAddress: 'TTTM Vincom Plaza, 50A Lê Văn Việt, P. Hiệp Phú, TP. Thủ Đức, TP. Hồ Chí Minh', distanceKm: 4 },
  { prov: ['ho chi minh'], dist: ['tan binh', 'tan phu', 'binh tan'], ward: [], storeName: 'WinMart Cộng Hòa', storeAddress: 'TTTM Vincom Plaza, 15-17 Cộng Hòa, P. 4, Q. Tân Bình, TP. Hồ Chí Minh', distanceKm: 4 },
  { prov: ['ho chi minh'], dist: ['go vap', 'quan 12'], ward: [], storeName: 'WinMart Phan Văn Trị', storeAddress: 'TTTM Vincom Plaza, 12 Phan Văn Trị, P. 7, Q. Gò Vấp, TP. Hồ Chí Minh', distanceKm: 4 },
  { prov: ['ho chi minh'], dist: [], ward: [], storeName: 'WinMart Đồng Khởi', storeAddress: 'Tầng hầm TTTM Vincom Center, 72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh', distanceKm: 3 },

  // Đà Nẵng
  { prov: ['da nang'], dist: ['son tra', 'ngu hanh son'], ward: [], storeName: 'WinMart Vincom Plaza Ngô Quyền', storeAddress: 'TTTM Vincom Plaza, 910A Ngô Quyền, P. An Hải Bắc, Q. Sơn Trà, TP. Đà Nẵng', distanceKm: 3 },
  { prov: ['da nang'], dist: ['hai chau'], ward: ['hoa thuan'], storeName: 'WinMart+ 445 Trưng Nữ Vương', storeAddress: 'Số 445 Trưng Nữ Vương, P. Hòa Thuận Tây, Q. Hải Châu, TP. Đà Nẵng', distanceKm: 2 },
  { prov: ['da nang'], dist: [], ward: [], storeName: 'WinMart+ 357 Ông Ích Khiêm', storeAddress: 'Số 357 Ông Ích Khiêm, P. Hải Châu II, Q. Hải Châu, TP. Đà Nẵng', distanceKm: 3 },

  // Hải Phòng
  { prov: ['hai phong'], dist: ['hong bang', 'an duong'], ward: [], storeName: 'WinMart Vincom Plaza Imperia Hải Phòng', storeAddress: 'TTTM Vincom Plaza Imperia, Đ. Bạch Đằng, P. Thượng Lý, Q. Hồng Bàng, TP. Hải Phòng', distanceKm: 4 },
  { prov: ['hai phong'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Lê Thánh Tôn', storeAddress: 'Số 1 Lê Thánh Tôn, P. Máy Tơ, Q. Ngô Quyền, TP. Hải Phòng', distanceKm: 3 },

  // Cần Thơ & các tỉnh thành khác có WinMart Vincom
  { prov: ['can tho'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Xuân Khánh', storeAddress: 'TTTM Vincom Plaza Xuân Khánh, 209 Đường Hùng Vương, P. Thới Bình, Q. Ninh Kiều, TP. Cần Thơ', distanceKm: 4 },
  { prov: ['binh duong'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Dĩ An', storeAddress: 'Tầng 2, TTTM Vincom Plaza Dĩ An, Đ. Nguyễn Thị Minh Khai, P. Tân Đông Hiệp, TP. Dĩ An, Bình Dương', distanceKm: 5 },
  { prov: ['dong nai'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Biên Hòa', storeAddress: 'TTTM Vincom Plaza Biên Hòa, 1096 Phạm Văn Thuận, P. Tam Hiệp, TP. Biên Hòa, Đồng Nai', distanceKm: 4 },
  { prov: ['khanh hoa'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Trần Phú', storeAddress: 'Tầng 2, TTTM Vincom Plaza, 78-80 Trần Phú, P. Lộc Thọ, TP. Nha Trang, Khánh Hòa', distanceKm: 4 },
  { prov: ['quang ninh'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Hạ Long', storeAddress: 'Tầng 2, TTTM Vincom Plaza Hạ Long, Khu Cột Đồng Hồ, P. Bạch Đằng, TP. Hạ Long, Quảng Ninh', distanceKm: 4 },
  { prov: ['nghe an'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Vinh', storeAddress: 'TTTM Vincom Plaza Vinh, Đ. Quang Trung, P. Thành Vinh, TP. Vinh, Nghệ An', distanceKm: 4 },
  { prov: ['thanh hoa'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Thanh Hóa', storeAddress: 'TTTM Vincom Plaza, 27 Trần Phú, P. Hạc Thành, TP. Thanh Hóa, Thanh Hóa', distanceKm: 4 },
  { prov: ['bac ninh'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Bắc Ninh', storeAddress: 'TTTM Vincom Plaza Bắc Ninh, Ngã 6 Lý Thái Tổ – Trần Hưng Đạo, P. Suối Hoa, TP. Bắc Ninh, Bắc Ninh', distanceKm: 4 },
  { prov: ['lam dong'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Bảo Lộc', storeAddress: 'Tầng 2, TTTM Vincom Plaza Bảo Lộc, 83 Lê Hồng Phong, Phường 1, TP. Bảo Lộc, Lâm Đồng', distanceKm: 5 },
];

const REGIONAL_SOUTH_KEYS = ['vung tau', 'tay ninh', 'long an', 'tien giang', 'ben tre', 'vinh long', 'dong thap', 'an giang', 'kien giang', 'ca mau', 'bac lieu', 'soc trang', 'tra vinh', 'hau giang', 'binh phuoc'];
const REGIONAL_CENTRAL_KEYS = ['quang tri', 'quang binh', 'ha tinh', 'quang nam', 'quang ngai', 'binh dinh', 'phu yen', 'dak lak', 'gia lai', 'kon tum', 'dak nong', 'ninh thuan', 'binh thuan'];

export const resolveStoreByArea = (province, district, ward) => {
  const exact = AREA_DIRECTORY[province]?.[district]?.[ward];
  if (exact) return exact;

  const pNorm = foldVn(province);
  const dNorm = foldVn(district);
  const wNorm = foldVn(ward);

  for (const rule of DISTRICT_STORE_RULES) {
    if (!rule.prov.some((pk) => pNorm.includes(pk))) continue;
    const distMatch = rule.dist.length === 0 || rule.dist.some((dk) => dNorm.includes(dk));
    if (!distMatch) continue;
    const wardMatch = rule.ward.length === 0 || rule.ward.some((wk) => wNorm.includes(wk));
    if (!wardMatch) continue;
    return {
      storeName: rule.storeName,
      storeAddress: rule.storeAddress,
      storePhone: '0247 1066866',
      distanceKm: rule.distanceKm,
    };
  }

  // Fallback theo trung tâm điều phối WinMart thực tế gần nhất theo vùng miền
  if (REGIONAL_SOUTH_KEYS.some((k) => pNorm.includes(k))) {
    return {
      storeName: 'WinMart Đồng Khởi (Điều phối miền Nam)',
      storeAddress: 'Tầng hầm TTTM Vincom Center, 72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      storePhone: '0247 1066866',
      distanceKm: 8,
    };
  }
  if (REGIONAL_CENTRAL_KEYS.some((k) => pNorm.includes(k))) {
    return {
      storeName: 'WinMart Vincom Plaza Huế (Điều phối miền Trung)',
      storeAddress: 'Tầng hầm TTTM Vincom Plaza Huế, Số 50A Hùng Vương, Q. Thuận Hóa, Thành phố Huế',
      storePhone: '0247 1066866',
      distanceKm: 8,
    };
  }

  return {
    storeName: 'WinMart Vincom Center Bà Triệu',
    storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, P. Lê Đại Hành, Q. Hai Bà Trưng, TP. Hà Nội',
    storePhone: '0247 1066866',
    distanceKm: 6,
  };
};
