/**
 * Cloudflare D1 SQL Client & Repository for SAMO Weave Atelier
 * Runs strictly on the server backend (Node.js/Express)
 * Never imported into client bundles.
 */

function serializeProductD1Meta(p: Record<string, any>): {
  discountBadgeColumn: string | null;
  discountPercentColumn: number | null;
  featuredColumn: number;
  customStyleColumn: string;
} {
  const rawType = p?.discountType;
  const discountType: 'none' | 'percentage' | 'fixed' =
    rawType === 'percentage' || rawType === 'fixed' ? rawType : 'none';
  const rawVal = Number(p?.discountValue ?? p?.discountPercent) || 0;
  const discountValue =
    discountType !== 'none' && rawVal > 0
      ? Math.round(rawVal * 100) / 100
      : 0;
  const effectiveDiscountType: 'none' | 'percentage' | 'fixed' =
    discountValue > 0 ? discountType : 'none';

  const isNewArrival =
    typeof p?.isNewArrival === 'boolean'
      ? p.isNewArrival
      : Boolean(p?.featured);

  const showInHomeNewArrivals = isNewArrival
    ? typeof p?.showInHomeNewArrivals === 'boolean'
      ? p.showInHomeNewArrivals
      : true
    : false;

  const homeNewArrivalsOrder =
    typeof p?.homeNewArrivalsOrder === 'number' &&
    Number.isFinite(p.homeNewArrivalsOrder) &&
    p.homeNewArrivalsOrder > 0
      ? Math.floor(p.homeNewArrivalsOrder)
      : undefined;

  const isHomeCategoryCover =
    typeof p?.isHomeCategoryCover === 'boolean'
      ? p.isHomeCategoryCover
      : undefined;

  const showInHomeBags =
    typeof p?.showInHomeBags === 'boolean' ? p.showInHomeBags : undefined;

  const homeBagsOrder =
    typeof p?.homeBagsOrder === 'number' &&
    Number.isFinite(p.homeBagsOrder) &&
    p.homeBagsOrder > 0
      ? Math.floor(p.homeBagsOrder)
      : undefined;

  const envelope = {
    _samoMeta: 1,
    discountType: effectiveDiscountType,
    discountValue,
    isNewArrival,
    showInHomeNewArrivals,
    ...(homeNewArrivalsOrder !== undefined ? { homeNewArrivalsOrder } : {}),
    ...(isHomeCategoryCover !== undefined ? { isHomeCategoryCover } : {}),
    ...(showInHomeBags !== undefined ? { showInHomeBags } : {}),
    ...(homeBagsOrder !== undefined ? { homeBagsOrder } : {}),
  };

  return {
    discountBadgeColumn:
      effectiveDiscountType !== 'none' ? effectiveDiscountType : null,
    discountPercentColumn: discountValue > 0 ? discountValue : null,
    featuredColumn: isNewArrival ? 1 : 0,
    customStyleColumn: JSON.stringify(envelope),
  };
}

function deserializeProductD1Meta(row: Record<string, any>) {
  let parsedEnvelope: Record<string, any> | null = null;
  if (
    typeof row?.custom_style === 'string' &&
    row.custom_style.trim().startsWith('{')
  ) {
    try {
      const obj = JSON.parse(row.custom_style);
      if (obj && typeof obj === 'object') {
        parsedEnvelope = obj;
      }
    } catch {
      parsedEnvelope = null;
    }
  }

  const rawBadge =
    typeof parsedEnvelope?.discountType === 'string'
      ? parsedEnvelope.discountType
      : typeof row?.discount_badge === 'string'
      ? row.discount_badge.trim().toLowerCase()
      : '';

  const rawVal =
    typeof parsedEnvelope?.discountValue === 'number'
      ? parsedEnvelope.discountValue
      : Number(row?.discount_percent) || 0;

  let discountType: 'none' | 'percentage' | 'fixed' = 'none';
  if (rawBadge === 'percentage' || rawBadge === 'fixed') {
    discountType = rawBadge;
  } else if (rawVal > 0) {
    discountType = 'percentage';
  }

  const discountValue =
    discountType !== 'none' && rawVal > 0
      ? Math.round(rawVal * 100) / 100
      : 0;
  if (discountValue <= 0) {
    discountType = 'none';
  }

  const isNewArrival =
    typeof parsedEnvelope?.isNewArrival === 'boolean'
      ? parsedEnvelope.isNewArrival
      : Boolean(row?.featured);

  const showInHomeNewArrivals = !isNewArrival
    ? false
    : typeof parsedEnvelope?.showInHomeNewArrivals === 'boolean'
    ? parsedEnvelope.showInHomeNewArrivals
    : undefined;

  const homeNewArrivalsOrder =
    typeof parsedEnvelope?.homeNewArrivalsOrder === 'number' &&
    Number.isFinite(parsedEnvelope.homeNewArrivalsOrder) &&
    parsedEnvelope.homeNewArrivalsOrder > 0
      ? Math.floor(parsedEnvelope.homeNewArrivalsOrder)
      : undefined;

  const isHomeCategoryCover =
    typeof parsedEnvelope?.isHomeCategoryCover === 'boolean'
      ? parsedEnvelope.isHomeCategoryCover
      : undefined;

  const showInHomeBags =
    typeof parsedEnvelope?.showInHomeBags === 'boolean'
      ? parsedEnvelope.showInHomeBags
      : undefined;

  const homeBagsOrder =
    typeof parsedEnvelope?.homeBagsOrder === 'number' &&
    Number.isFinite(parsedEnvelope.homeBagsOrder) &&
    parsedEnvelope.homeBagsOrder > 0
      ? Math.floor(parsedEnvelope.homeBagsOrder)
      : undefined;

  return {
    discountType,
    discountValue,
    isNewArrival,
    featured: isNewArrival,
    ...(showInHomeNewArrivals !== undefined ? { showInHomeNewArrivals } : {}),
    ...(homeNewArrivalsOrder !== undefined ? { homeNewArrivalsOrder } : {}),
    ...(isHomeCategoryCover !== undefined ? { isHomeCategoryCover } : {}),
    ...(showInHomeBags !== undefined ? { showInHomeBags } : {}),
    ...(homeBagsOrder !== undefined ? { homeBagsOrder } : {}),
  };
}

export interface D1Config {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

export function getD1Config(): D1Config {
  return {
    accountId: (
      process.env.CLOUDFLARE_ACCOUNT_ID || ''
    ).trim(),
    databaseId: (
      process.env.CLOUDFLARE_D1_DATABASE_ID || ''
    ).trim(),
    apiToken: (
      process.env.CLOUDFLARE_D1_API_TOKEN || ''
    ).trim(),
  };
}

interface D1ApiResponse<T = any> {
  result: Array<{
    results: T[];
    success: boolean;
    meta: {
      changes: number;
      last_row_id: number;
      duration: number;
      rows_read: number;
      rows_written: number;
    };
  }>;
  errors: Array<{ message: string; code: number }>;
  messages: string[];
  success: boolean;
}

export function hasD1Config(): boolean {
  const cfg = getD1Config();
  return Boolean(cfg.accountId && cfg.databaseId && cfg.apiToken);
}

/**
 * Execute a SQL query against Cloudflare D1 via the REST API.
 */
export async function d1Query<T = any>(
  sql: string,
  params: unknown[] = []
): Promise<{ results: T[]; changes: number; success: boolean }> {
  const config = getD1Config();
  if (!config.accountId || !config.databaseId || !config.apiToken) {
    throw new Error('Cloudflare D1 REST credentials not configured in local environment.');
  }
  const url = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/d1/database/${config.databaseId}/query`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ sql, params }),
  });

  if (!resp.ok) {
    const errorText = await resp.text();
    throw new Error(`D1 query HTTP ${resp.status}: ${errorText}`);
  }

  const data = (await resp.json()) as D1ApiResponse<T>;
  if (!data.success || (data.errors && data.errors.length > 0)) {
    const errMsg =
      data.errors?.map((e) => e.message).join(', ') || 'Unknown D1 error';
    throw new Error(`D1 query error: ${errMsg}`);
  }

  const firstResult = data.result?.[0];
  return {
    results: firstResult?.results || [],
    changes: firstResult?.meta?.changes || 0,
    success: firstResult?.success ?? true,
  };
}

/**
 * Initialize all relational tables in Cloudflare D1 SQL.
 */
export async function initD1Schema(): Promise<void> {
  if (!hasD1Config()) return;
  const schemaStatements = [
    `CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT,
      description TEXT,
      department TEXT NOT NULL,
      display_order REAL NOT NULL DEFAULT 0,
      hidden_from_nav INTEGER NOT NULL DEFAULT 0,
      size_guides TEXT,
      created_at TEXT
    );`,

    `CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      garment_code TEXT,
      department TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      original_price REAL,
      discount_percent REAL,
      discount_badge TEXT,
      style TEXT NOT NULL DEFAULT 'Classic Luxury',
      custom_style TEXT,
      materials TEXT,
      sizes TEXT,
      size_quantities TEXT,
      image_url TEXT,
      gallery_urls TEXT,
      has_colors INTEGER NOT NULL DEFAULT 0,
      color_variants TEXT,
      is_full_set INTEGER NOT NULL DEFAULT 0,
      full_set_pieces TEXT,
      in_stock INTEGER NOT NULL DEFAULT 1,
      hidden_from_store INTEGER NOT NULL DEFAULT 0,
      preorder_enabled INTEGER NOT NULL DEFAULT 0,
      description TEXT,
      details TEXT,
      featured INTEGER NOT NULL DEFAULT 0,
      size_type TEXT,
      created_at TEXT,
      updated_at TEXT
    );`,

    `CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      customer_email TEXT,
      customer_phone TEXT,
      customer_address TEXT,
      customer_city TEXT,
      delivery_method TEXT,
      total_price REAL NOT NULL,
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      delivery_fee REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      promo_code TEXT,
      order_notes TEXT,
      items TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );`,

    `CREATE TABLE IF NOT EXISTS preorders (
      id TEXT PRIMARY KEY,
      product_id TEXT,
      product_name TEXT NOT NULL,
      size TEXT,
      color_name TEXT,
      client_name TEXT NOT NULL,
      client_email TEXT,
      client_phone TEXT,
      selected_size TEXT,
      selected_color TEXT,
      customer_contact TEXT,
      product_image TEXT,
      department TEXT,
      category TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );`,

    `CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      source TEXT DEFAULT 'footer',
      subscribed_at TEXT NOT NULL
    );`,

    `CREATE TABLE IF NOT EXISTS promo_codes (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      discount_type TEXT NOT NULL DEFAULT 'percentage',
      discount_value REAL NOT NULL,
      min_order_amount REAL DEFAULT 0,
      max_uses_per_email INTEGER DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT
    );`,

    `CREATE TABLE IF NOT EXISTS admins (
      email TEXT PRIMARY KEY,
      id TEXT,
      role TEXT NOT NULL DEFAULT 'admin',
      added_at TEXT,
      added_by TEXT,
      created_at TEXT
    );`,

    `CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );`,
  ];

  for (const stmt of schemaStatements) {
    await d1Query(stmt);
  }
  const additiveMigrations = [
    'ALTER TABLE products ADD COLUMN garment_code TEXT;',
    'ALTER TABLE products ADD COLUMN hidden_from_store INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE promo_codes ADD COLUMN max_uses_per_email INTEGER DEFAULT 0;',
    'ALTER TABLE categories ADD COLUMN slug TEXT;',
    'ALTER TABLE categories ADD COLUMN description TEXT;',
    'ALTER TABLE preorders ADD COLUMN selected_size TEXT;',
    'ALTER TABLE preorders ADD COLUMN selected_color TEXT;',
    'ALTER TABLE preorders ADD COLUMN customer_contact TEXT;',
    'ALTER TABLE preorders ADD COLUMN product_image TEXT;',
    'ALTER TABLE preorders ADD COLUMN department TEXT;',
    'ALTER TABLE preorders ADD COLUMN category TEXT;',
    'ALTER TABLE admins ADD COLUMN id TEXT;',
    'ALTER TABLE admins ADD COLUMN created_at TEXT;',
  ];
  for (const alterSql of additiveMigrations) {
    try {
      await d1Query(alterSql);
    } catch {
      // Column already exists
    }
  }
}

/**
 * Persisted catalog shape matching server.ts & frontend
 */
export interface PersistedCatalogState {
  updatedAt: number;
  products?: unknown[];
  deletedProductIds?: string[];
  categories?: unknown[];
  deletedCategoryIds?: string[];
  promoCodes?: unknown[];
  customMaterials?: string[];
  customColors?: string[];
  orders?: unknown[];
  deletedOrderIds?: string[];
  preorders?: unknown[];
  admins?: unknown[];
  siteBanners?: Record<string, unknown>;
  autoAcceptOrders?: boolean;
  showLowStockCount?: boolean;
  shrinkUploadsEnabled?: boolean;
  newsletterSubscribers?: unknown[];
  newsletterPopupConfig?: Record<string, unknown>;
  seoConfig?: Record<string, unknown>;
  sizeGuideConfig?: Record<string, unknown>;
  codEnabled?: boolean;
  adminNotificationState?: Record<string, unknown>;
  newsletterPopupImpressions?: Record<string, { date: string; count: number }>;
}

export interface NewsletterSubscriberRecord {
  id: string;
  email: string;
  phone?: string;
  source?: 'footer' | 'popup';
  subscribedAt: string;
}

function safeParseJson<T = any>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * Reads the complete catalog state from Cloudflare D1 SQL.
 */
export async function readD1CatalogState(): Promise<PersistedCatalogState | null> {
  if (!hasD1Config()) return null;
  try {
    const [
      productsRes,
      categoriesRes,
      ordersRes,
      preordersRes,
      newsletterRes,
      promoRes,
      adminsRes,
      settingsRes,
    ] = await Promise.all([
      d1Query<any>('SELECT * FROM products ORDER BY name ASC;'),
      d1Query<any>('SELECT * FROM categories ORDER BY display_order ASC;'),
      d1Query<any>('SELECT * FROM orders ORDER BY created_at DESC;'),
      d1Query<any>('SELECT * FROM preorders ORDER BY created_at DESC;'),
      d1Query<any>(
        'SELECT * FROM newsletter_subscribers ORDER BY subscribed_at DESC;'
      ),
      d1Query<any>('SELECT * FROM promo_codes ORDER BY created_at DESC;'),
      d1Query<any>('SELECT * FROM admins;'),
      d1Query<any>('SELECT key, value, updated_at FROM settings;'),
    ]);

    // Parse products
    const products = productsRes.results.map((p) => {
      const parsedSetPieces = p.full_set_pieces
        ? JSON.parse(p.full_set_pieces)
        : [];
      const unpackedMeta = deserializeProductD1Meta(p);
      return {
        id: p.id,
        name: p.name,
        garmentCode: p.garment_code ?? undefined,
        department: p.department,
        category: p.category,
        price: p.price,
        originalPrice: p.original_price ?? undefined,
        discountPercent: p.discount_percent ?? undefined,
        discountBadge: p.discount_badge ?? undefined,
        discountType: unpackedMeta.discountType,
        discountValue: unpackedMeta.discountValue,
        style: p.style || 'Classic Luxury',
        customStyle: p.custom_style ?? undefined,
        materials: p.materials ? JSON.parse(p.materials) : [],
        sizes: p.sizes ? JSON.parse(p.sizes) : [],
        sizeQuantities: p.size_quantities ? JSON.parse(p.size_quantities) : {},
        imageUrl: p.image_url || '',
        galleryUrls: p.gallery_urls ? JSON.parse(p.gallery_urls) : [],
        hasColors: Boolean(p.has_colors),
        colorVariants: p.color_variants ? JSON.parse(p.color_variants) : [],
        isFullSet: Boolean(p.is_full_set),
        setItems: parsedSetPieces,
        fullSetPieces: parsedSetPieces,
        inStock: Boolean(p.in_stock),
        hiddenFromStore: Boolean(p.hidden_from_store),
        preorderEnabled: Boolean(p.preorder_enabled),
        description: p.description || '',
        details: p.details ? JSON.parse(p.details) : [],
        isNewArrival: unpackedMeta.isNewArrival,
        featured: unpackedMeta.featured,
        ...(unpackedMeta.showInHomeNewArrivals !== undefined
          ? { showInHomeNewArrivals: unpackedMeta.showInHomeNewArrivals }
          : {}),
        ...(unpackedMeta.homeNewArrivalsOrder !== undefined
          ? { homeNewArrivalsOrder: unpackedMeta.homeNewArrivalsOrder }
          : {}),
        ...(unpackedMeta.isHomeCategoryCover !== undefined
          ? { isHomeCategoryCover: unpackedMeta.isHomeCategoryCover }
          : {}),
        ...(unpackedMeta.showInHomeBags !== undefined
          ? { showInHomeBags: unpackedMeta.showInHomeBags }
          : {}),
        ...(unpackedMeta.homeBagsOrder !== undefined
          ? { homeBagsOrder: unpackedMeta.homeBagsOrder }
          : {}),
        sizeType: p.size_type || 'letter',
        createdAt: p.created_at || new Date().toISOString(),
        updatedAt: p.updated_at || new Date().toISOString(),
      };
    });

    // Parse categories
    const categories = categoriesRes.results.map((c) => ({
      id: c.id,
      name: c.name,
      ...(typeof c.slug === 'string' && c.slug.trim()
        ? { slug: c.slug.trim() }
        : {}),
      ...(typeof c.description === 'string' && c.description.trim()
        ? { description: c.description }
        : {}),
      department: c.department,
      sortOrder:
        typeof c.display_order === 'number' && Number.isFinite(c.display_order)
          ? c.display_order
          : undefined,
      displayOrder: c.display_order ?? 0,
      active: !Boolean(c.hidden_from_nav),
      hiddenFromNav: Boolean(c.hidden_from_nav),
      sizeGuides: c.size_guides ? JSON.parse(c.size_guides) : undefined,
      createdAt: c.created_at || new Date().toISOString(),
    }));

    // Parse orders
    const orders = ordersRes.results.map((o) => {
      const parsedItems = safeParseJson<any[]>(o.items, []);
      const parsedMeta = safeParseJson<Record<string, any> | null>(
        o.order_notes,
        null
      );
      const shippingLoc =
        parsedMeta?.shippingLocation ||
        o.customer_address ||
        o.customer_city ||
        '';
      return {
        id: o.id,
        orderNumber: parsedMeta?.orderNumber || o.id,
        customerName: o.customer_name,
        customerEmail: o.customer_email || '',
        customerPhone: o.customer_phone || '',
        shippingLocation: shippingLoc,
        customerAddress: o.customer_address || shippingLoc,
        customerCity: o.customer_city || '',
        deliveryMethod: o.delivery_method || 'Standard Delivery',
        paymentMethod: parsedMeta?.paymentMethod || 'COD',
        paymentVerified: Boolean(parsedMeta?.paymentVerified),
        totalPrice: Number(o.total_price) || 0,
        subtotal: Number(o.subtotal) || 0,
        discountAmount: Number(o.discount_amount) || 0,
        deliveryFee: Number(o.delivery_fee) || 0,
        status: o.status,
        promoCode: o.promo_code || undefined,
        itemsSummary: parsedMeta?.itemsSummary || '',
        itemsCount:
          Number(parsedMeta?.itemsCount) ||
          parsedItems.reduce(
            (sum, it) => sum + (Number(it?.quantity) || 1),
            0
          ) ||
          1,
        primaryProductName:
          parsedMeta?.primaryProductName ||
          parsedItems[0]?.productName ||
          'SAMO Order',
        primaryProductSize:
          parsedMeta?.primaryProductSize ||
          parsedItems[0]?.selectedSize ||
          'OS',
        primaryProductImage:
          parsedMeta?.primaryProductImage ||
          parsedItems[0]?.imageUrl ||
          '',
        orderedItems: parsedItems,
        items: parsedItems,
        createdAt: o.created_at,
        updatedAt: o.updated_at,
      };
    });

    // Parse preorders
    const preorders = preordersRes.results.map((pr) => {
      const parsedEmailMeta =
        typeof pr.client_email === 'string' &&
        pr.client_email.trim().startsWith('{')
          ? safeParseJson<Record<string, any> | null>(pr.client_email, null)
          : null;
      const contactVal =
        pr.customer_contact ||
        pr.client_name ||
        pr.client_phone ||
        (parsedEmailMeta ? parsedEmailMeta.clientEmail : pr.client_email) ||
        '';
      const resolvedSize = pr.selected_size || pr.size || '';
      const resolvedColor = pr.selected_color || pr.color_name || undefined;
      const resolvedImage =
        pr.product_image || parsedEmailMeta?.productImage || '';
      const resolvedDept =
        (pr.department || parsedEmailMeta?.department) === 'kids'
          ? 'kids'
          : 'women';
      const resolvedCategory =
        pr.category || parsedEmailMeta?.category || '';
      return {
        id: pr.id,
        productId: pr.product_id || '',
        productName: pr.product_name || '',
        productImage: resolvedImage,
        department: resolvedDept,
        category: resolvedCategory,
        selectedSize: resolvedSize,
        size: resolvedSize,
        ...(resolvedColor
          ? { selectedColor: resolvedColor, colorName: resolvedColor }
          : {}),
        customerContact: contactVal,
        clientName: pr.client_name || contactVal,
        clientEmail: parsedEmailMeta
          ? parsedEmailMeta.clientEmail || ''
          : pr.client_email || '',
        clientPhone: pr.client_phone || '',
        status: pr.status === 'notified' ? 'notified' : 'pending',
        createdAt: pr.created_at,
      };
    });

    // Parse newsletter subscribers
    const newsletterSubscribers = newsletterRes.results.map((n) => ({
      id: n.id,
      email: n.email,
      phone: n.phone || undefined,
      source: n.source || 'footer',
      subscribedAt: n.subscribed_at,
    }));

    // Parse promo codes
    const promoCodes = promoRes.results.map((pc) => ({
      id: pc.id,
      code: pc.code,
      discountType: pc.discount_type === 'fixed' ? 'fixed' : 'percentage',
      discountValue: pc.discount_value,
      minOrderAmount: pc.min_order_amount ?? 0,
      maxUsesPerEmail:
        Number(pc.max_uses_per_email) > 0
          ? Number(pc.max_uses_per_email)
          : undefined,
      isActive: Boolean(pc.is_active),
      active: Boolean(pc.is_active),
      createdAt: pc.created_at,
    }));

    // Parse admins
    const admins = adminsRes.results.map((a) => ({
      id: a.id || a.email,
      email: a.email,
      role: a.role || 'admin',
      addedAt: a.added_at || a.created_at,
      createdAt: a.created_at || a.added_at || new Date().toISOString(),
      addedBy: a.added_by || 'Super Admin',
    }));

    // Parse settings
    const settingsMap: Record<string, any> = {};
    let maxUpdatedAt = 0;
    for (const row of settingsRes.results) {
      try {
        settingsMap[row.key] = JSON.parse(row.value);
      } catch {
        settingsMap[row.key] = row.value;
      }
      if (row.updated_at > maxUpdatedAt) {
        maxUpdatedAt = row.updated_at;
      }
    }

    const deletedOrderIdsList: string[] = Array.isArray(
      settingsMap.deletedOrderIds
    )
      ? settingsMap.deletedOrderIds
      : [];
    const deletedOrderSet = new Set(deletedOrderIdsList);
    const filteredOrders = orders.filter((o) => !deletedOrderSet.has(o.id));

    return {
      updatedAt: maxUpdatedAt || Date.now(),
      products,
      categories,
      orders: filteredOrders,
      preorders,
      newsletterSubscribers,
      promoCodes,
      admins,
      siteBanners: settingsMap.siteBanners || undefined,
      autoAcceptOrders:
        typeof settingsMap.autoAcceptOrders === 'boolean'
          ? settingsMap.autoAcceptOrders
          : true,
      showLowStockCount:
        typeof settingsMap.showLowStockCount === 'boolean'
          ? settingsMap.showLowStockCount
          : false,
      shrinkUploadsEnabled:
        typeof settingsMap.shrinkUploadsEnabled === 'boolean'
          ? settingsMap.shrinkUploadsEnabled
          : true,
      codEnabled:
        typeof settingsMap.codEnabled === 'boolean'
          ? settingsMap.codEnabled
          : false,
      newsletterPopupConfig: settingsMap.newsletterPopupConfig || undefined,
      seoConfig: settingsMap.seoConfig || undefined,
      sizeGuideConfig: settingsMap.sizeGuideConfig || undefined,
      customMaterials: settingsMap.customMaterials || undefined,
      customColors: settingsMap.customColors || undefined,
      deletedProductIds: settingsMap.deletedProductIds || [],
      deletedCategoryIds: settingsMap.deletedCategoryIds || [],
      deletedOrderIds: deletedOrderIdsList,
      newsletterPopupImpressions:
        settingsMap.newsletterPopupImpressions || undefined,
      adminNotificationState:
        settingsMap.adminNotificationState || undefined,
    };
  } catch (err) {
    console.warn('[SAMO D1] Failed to read catalog from D1:', err);
    return null;
  }
}

/**
 * Atomically upsert a single product in D1 SQL.
 */
export async function upsertD1Product(p: any): Promise<void> {
  const sql = `INSERT INTO products (
    id, name, garment_code, department, category, price, original_price, discount_percent, discount_badge,
    style, custom_style, materials, sizes, size_quantities, image_url, gallery_urls,
    has_colors, color_variants, is_full_set, full_set_pieces, in_stock, hidden_from_store, preorder_enabled,
    description, details, featured, size_type, created_at, updated_at
  ) VALUES (
    ?, ?, ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?
  ) ON CONFLICT(id) DO UPDATE SET
    name=excluded.name,
    garment_code=excluded.garment_code,
    department=excluded.department,
    category=excluded.category,
    price=excluded.price,
    original_price=excluded.original_price,
    discount_percent=excluded.discount_percent,
    discount_badge=excluded.discount_badge,
    style=excluded.style,
    custom_style=excluded.custom_style,
    materials=excluded.materials,
    sizes=excluded.sizes,
    size_quantities=excluded.size_quantities,
    image_url=excluded.image_url,
    gallery_urls=excluded.gallery_urls,
    has_colors=excluded.has_colors,
    color_variants=excluded.color_variants,
    is_full_set=excluded.is_full_set,
    full_set_pieces=excluded.full_set_pieces,
    in_stock=excluded.in_stock,
    hidden_from_store=excluded.hidden_from_store,
    preorder_enabled=excluded.preorder_enabled,
    description=excluded.description,
    details=excluded.details,
    featured=excluded.featured,
    size_type=excluded.size_type,
    updated_at=excluded.updated_at;`;

  const setPiecesPayload = Array.isArray(p.setItems)
    ? p.setItems
    : Array.isArray(p.fullSetPieces)
    ? p.fullSetPieces
    : [];

  const serializedMeta = serializeProductD1Meta(p || {});

  const params = [
    p.id,
    p.name || '',
    p.garmentCode ?? null,
    p.department || 'women',
    p.category || 'Tops',
    p.price ?? 0,
    p.originalPrice ?? null,
    serializedMeta.discountPercentColumn,
    serializedMeta.discountBadgeColumn,
    p.style || 'Classic Luxury',
    serializedMeta.customStyleColumn,
    JSON.stringify(Array.isArray(p.materials) ? p.materials : []),
    JSON.stringify(Array.isArray(p.sizes) ? p.sizes : []),
    JSON.stringify(p.sizeQuantities || {}),
    p.imageUrl || '',
    JSON.stringify(Array.isArray(p.galleryUrls) ? p.galleryUrls : []),
    p.hasColors ? 1 : 0,
    JSON.stringify(Array.isArray(p.colorVariants) ? p.colorVariants : []),
    p.isFullSet ? 1 : 0,
    JSON.stringify(setPiecesPayload),
    p.inStock !== false ? 1 : 0,
    p.hiddenFromStore ? 1 : 0,
    p.preorderEnabled ? 1 : 0,
    p.description || '',
    JSON.stringify(Array.isArray(p.details) ? p.details : []),
    serializedMeta.featuredColumn,
    p.sizeType || 'letter',
    p.createdAt || new Date().toISOString(),
    p.updatedAt || new Date().toISOString(),
  ];

  await d1Query(sql, params);
}

/**
 * Atomically upsert a single category in D1 SQL.
 */
export async function upsertD1Category(c: any): Promise<void> {
  const sql = `INSERT INTO categories (
    id, name, slug, description, department, display_order, hidden_from_nav, size_guides, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name=excluded.name,
    slug=excluded.slug,
    description=excluded.description,
    department=excluded.department,
    display_order=excluded.display_order,
    hidden_from_nav=excluded.hidden_from_nav,
    size_guides=excluded.size_guides;`;

  const isHidden = c.active === false || Boolean(c.hiddenFromNav);
  const dispOrder =
    typeof c.sortOrder === 'number' && Number.isFinite(c.sortOrder)
      ? c.sortOrder
      : c.displayOrder ?? 0;

  const params = [
    c.id,
    c.name || '',
    c.slug || null,
    c.description ?? null,
    c.department || 'women',
    dispOrder,
    isHidden ? 1 : 0,
    c.sizeGuides ? JSON.stringify(c.sizeGuides) : null,
    c.createdAt || new Date().toISOString(),
  ];

  await d1Query(sql, params);
}

/**
 * Atomically upsert an order in D1 SQL.
 */
export async function upsertD1Order(o: any): Promise<void> {
  const lineItems = Array.isArray(o.orderedItems)
    ? o.orderedItems
    : Array.isArray(o.items)
    ? o.items
    : [];
  const orderMetaJson = JSON.stringify({
    orderNumber: o.orderNumber || o.id,
    shippingLocation: o.shippingLocation || o.customerAddress || '',
    paymentMethod: o.paymentMethod || 'COD',
    paymentVerified: Boolean(o.paymentVerified),
    itemsSummary: o.itemsSummary || '',
    itemsCount: o.itemsCount ?? lineItems.length,
    primaryProductName: o.primaryProductName || '',
    primaryProductSize: o.primaryProductSize || '',
    primaryProductImage: o.primaryProductImage || '',
  });
  const sql = `INSERT INTO orders (
    id, customer_name, customer_email, customer_phone, customer_address, customer_city,
    delivery_method, total_price, subtotal, discount_amount, delivery_fee, status,
    promo_code, order_notes, items, created_at, updated_at
  ) VALUES (
    ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?
  ) ON CONFLICT(id) DO UPDATE SET
    status=excluded.status,
    order_notes=excluded.order_notes,
    items=excluded.items,
    updated_at=excluded.updated_at;`;

  const params = [
    o.id,
    o.customerName || '',
    o.customerEmail || '',
    o.customerPhone || '',
    o.shippingLocation || o.customerAddress || '',
    o.customerCity || '',
    o.deliveryMethod || 'Standard Delivery',
    o.totalPrice ?? 0,
    o.subtotal ?? 0,
    o.discountAmount ?? 0,
    o.deliveryFee ?? 0,
    o.status || 'accepted',
    o.promoCode ?? null,
    orderMetaJson,
    JSON.stringify(lineItems),
    o.createdAt || new Date().toISOString(),
    o.updatedAt || new Date().toISOString(),
  ];

  await d1Query(sql, params);
}

/**
 * Atomically upsert a preorder in D1 SQL.
 */
export async function upsertD1Preorder(pr: any): Promise<void> {
  const sql = `INSERT INTO preorders (
    id, product_id, product_name, size, color_name, client_name, client_email, client_phone,
    selected_size, selected_color, customer_contact, product_image, department, category,
    status, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    status=excluded.status,
    selected_size=excluded.selected_size,
    selected_color=excluded.selected_color,
    customer_contact=excluded.customer_contact,
    product_image=excluded.product_image,
    department=excluded.department,
    category=excluded.category;`;

  const resolvedSize = pr.selectedSize || pr.size || '';
  const resolvedColor = pr.selectedColor || pr.colorName || null;
  const resolvedContact = pr.customerContact || pr.clientName || '';
  const resolvedImage = pr.productImage || '';
  const resolvedDept = pr.department === 'kids' ? 'kids' : 'women';
  const resolvedCategory = pr.category || '';
  const metaEnvelope = JSON.stringify({
    _samoPreMeta: 1,
    productImage: resolvedImage,
    department: resolvedDept,
    category: resolvedCategory,
    clientEmail: pr.clientEmail || '',
  });

  const params = [
    pr.id,
    pr.productId || null,
    pr.productName || '',
    resolvedSize,
    resolvedColor,
    resolvedContact || 'Client',
    metaEnvelope,
    pr.clientPhone || resolvedContact,
    resolvedSize,
    resolvedColor,
    resolvedContact,
    resolvedImage,
    resolvedDept,
    resolvedCategory,
    pr.status || 'pending',
    pr.createdAt || new Date().toISOString(),
  ];

  await d1Query(sql, params);
}

/**
 * Upsert a newsletter subscriber in D1 SQL.
 */
export async function upsertD1NewsletterSubscriber(
  sub: NewsletterSubscriberRecord
): Promise<void> {
  const sql = `INSERT INTO newsletter_subscribers (
    id, email, phone, source, subscribed_at
  ) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(email) DO UPDATE SET
    phone=excluded.phone,
    source=excluded.source;`;

  const params = [
    sub.id || `sub_${Date.now()}`,
    sub.email.toLowerCase().trim(),
    sub.phone || null,
    sub.source || 'footer',
    sub.subscribedAt || new Date().toISOString(),
  ];

  await d1Query(sql, params);
}

/**
 * Delete a newsletter subscriber from D1 SQL by id or email.
 */
export async function deleteD1NewsletterSubscriber(idOrEmail: string): Promise<void> {
  const clean = idOrEmail.trim();
  await d1Query(
    'DELETE FROM newsletter_subscribers WHERE id = ? OR LOWER(email) = ?;',
    [clean, clean.toLowerCase()]
  );
}

/**
 * Read all newsletter subscribers from D1 SQL.
 */
export async function readD1NewsletterSubscribers(): Promise<
  NewsletterSubscriberRecord[]
> {
  const res = await d1Query<any>(
    'SELECT * FROM newsletter_subscribers ORDER BY subscribed_at DESC;'
  );
  return res.results.map((r) => ({
    id: r.id,
    email: r.email,
    phone: r.phone || undefined,
    source: r.source || 'footer',
    subscribedAt: r.subscribed_at,
  }));
}

/**
 * Atomically upsert a setting key-value pair in D1 SQL.
 */
export async function upsertD1Setting(key: string, value: unknown): Promise<void> {
  const sql = `INSERT INTO settings (key, value, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET
    value=excluded.value,
    updated_at=excluded.updated_at;`;

  const payload = typeof value === 'string' ? value : JSON.stringify(value);
  await d1Query(sql, [key, payload, Date.now()]);
}

/**
 * Applies a full or partial catalog patch into Cloudflare D1 SQL.
 */
export async function writeD1CatalogPatch(
  patch: Partial<PersistedCatalogState>,
  current?: PersistedCatalogState | null
): Promise<void> {
  if (!hasD1Config()) return;
  // 1. Products
  if (Array.isArray(patch.products)) {
    for (const prod of patch.products as any[]) {
      if (prod && prod.id) {
        await upsertD1Product(prod);
      }
    }
  }

  // 2. Deleted Products
  if (Array.isArray(patch.deletedProductIds) && patch.deletedProductIds.length > 0) {
    for (const id of patch.deletedProductIds) {
      await d1Query('DELETE FROM products WHERE id = ?;', [id]);
    }
    await upsertD1Setting('deletedProductIds', patch.deletedProductIds);
  }

  // 3. Categories
  if (Array.isArray(patch.categories)) {
    for (const cat of patch.categories as any[]) {
      if (cat && cat.id) {
        await upsertD1Category(cat);
      }
    }
  }

  // 4. Deleted Categories
  if (Array.isArray(patch.deletedCategoryIds) && patch.deletedCategoryIds.length > 0) {
    for (const id of patch.deletedCategoryIds) {
      await d1Query('DELETE FROM categories WHERE id = ?;', [id]);
    }
    await upsertD1Setting('deletedCategoryIds', patch.deletedCategoryIds);
  }

  // 5. Orders & Deleted Orders (Non-destructive upsert + targeted delete of deletedOrderIds only)
  const deletedOrdIds: string[] = Array.isArray((patch as any).deletedOrderIds)
    ? (patch as any).deletedOrderIds
    : [];
  const deletedOrdSet = new Set(deletedOrdIds);
  if (deletedOrdIds.length > 0) {
    for (const id of deletedOrdIds) {
      await d1Query('DELETE FROM orders WHERE id = ?;', [id]);
    }
    await upsertD1Setting('deletedOrderIds', deletedOrdIds);
  }
  if (Array.isArray(patch.orders)) {
    for (const ord of patch.orders as any[]) {
      if (ord && ord.id && !deletedOrdSet.has(ord.id)) {
        await upsertD1Order(ord);
      }
    }
  }

  // 6. Preorders
  if (Array.isArray(patch.preorders)) {
    const incomingPreIds = new Set<string>();
    for (const pre of patch.preorders as any[]) {
      if (pre && pre.id) {
        incomingPreIds.add(pre.id);
        await upsertD1Preorder(pre);
      }
    }
    const existingPreorders = Array.isArray(current?.preorders)
      ? (current!.preorders as any[])
      : [];
    for (const oldPre of existingPreorders) {
      if (oldPre && oldPre.id && !incomingPreIds.has(oldPre.id)) {
        await d1Query('DELETE FROM preorders WHERE id = ?;', [oldPre.id]);
      }
    }
  }

  // 6B. Admins
  if (Array.isArray(patch.admins)) {
    const incomingAdminEmails = new Set<string>();
    for (const adm of patch.admins as any[]) {
      const email =
        typeof adm?.email === 'string' ? adm.email.trim().toLowerCase() : '';
      if (!email || email === 'charbelkorab11123@gmail.com') continue;
      incomingAdminEmails.add(email);
      const createdAtVal =
        adm.createdAt || adm.addedAt || new Date().toISOString();
      await d1Query(
        `INSERT INTO admins (id, email, role, added_at, added_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           id=excluded.id,
           role=excluded.role,
           added_by=excluded.added_by,
           created_at=excluded.created_at;`,
        [
          adm.id || email,
          email,
          adm.role || 'admin',
          createdAtVal,
          adm.addedBy || 'Super Admin',
          createdAtVal,
        ]
      );
    }
    const existingAdmins = Array.isArray(current?.admins)
      ? (current!.admins as any[])
      : [];
    for (const oldAdm of existingAdmins) {
      const oldEmail =
        typeof oldAdm?.email === 'string'
          ? oldAdm.email.trim().toLowerCase()
          : '';
      if (oldEmail && !incomingAdminEmails.has(oldEmail)) {
        await d1Query('DELETE FROM admins WHERE LOWER(email) = ?;', [oldEmail]);
      }
    }
  }

  // 7. Promo Codes
  if (Array.isArray(patch.promoCodes)) {
    const incomingPromoCodesUpper = new Set<string>();
    for (const pc of patch.promoCodes as any[]) {
      if (pc && pc.code) {
        const codeUpper = String(pc.code).trim().toUpperCase();
        incomingPromoCodesUpper.add(codeUpper);
        const isAct = pc.active !== undefined ? pc.active : pc.isActive;
        const maxUses = Math.max(
          0,
          Math.floor(Number(pc.maxUsesPerEmail) || 0)
        );
        const normType = pc.discountType === 'fixed' ? 'fixed' : 'percentage';
        await d1Query(
          `INSERT INTO promo_codes (id, code, discount_type, discount_value, min_order_amount, max_uses_per_email, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(code) DO UPDATE SET
             discount_type=excluded.discount_type,
             discount_value=excluded.discount_value,
             min_order_amount=excluded.min_order_amount,
             max_uses_per_email=excluded.max_uses_per_email,
             is_active=excluded.is_active;`,
          [
            pc.id || `promo_${Date.now()}`,
            codeUpper,
            normType,
            pc.discountValue ?? 0,
            pc.minOrderAmount ?? 0,
            maxUses,
            isAct !== false ? 1 : 0,
            pc.createdAt || new Date().toISOString(),
          ]
        );
      }
    }
    const existingPromoCodes = Array.isArray(current?.promoCodes)
      ? (current!.promoCodes as any[])
      : [];
    for (const oldPc of existingPromoCodes) {
      const oldCodeUpper =
        typeof oldPc?.code === 'string' ? oldPc.code.trim().toUpperCase() : '';
      if (oldCodeUpper && !incomingPromoCodesUpper.has(oldCodeUpper)) {
        await d1Query('DELETE FROM promo_codes WHERE UPPER(code) = ?;', [
          oldCodeUpper,
        ]);
      }
    }
  }

  // 8. Settings
  const settingsKeys = [
    'siteBanners',
    'autoAcceptOrders',
    'showLowStockCount',
    'shrinkUploadsEnabled',
    'codEnabled',
    'newsletterPopupConfig',
    'seoConfig',
    'sizeGuideConfig',
    'customMaterials',
    'customColors',
    'newsletterPopupImpressions',
    'adminNotificationState',
  ] as const;

  for (const key of settingsKeys) {
    if (patch[key] !== undefined) {
      await upsertD1Setting(key, patch[key]);
    }
  }
}
