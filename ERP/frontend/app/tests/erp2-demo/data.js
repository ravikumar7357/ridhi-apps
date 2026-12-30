/* Made-up records in the ERP's own shapes. */
const sku = (code, subtype, color, size, more) => Object.assign({ sku: code, brand: 'CPC', articleType: subtype === 'Printed' ? 'Table cover' : 'Cushion',
  subtype, color, size, manufacturer: 'Ridhi', cuttingRequired: true }, more);
const DEMO_TREE = {
  pt_masterDB: {
    mdb_1: sku('CPCC101-1818', 'Plain', 'Blue', '18x18', { fabric: 'Sheeting 62', consumption: 0.9, isZip: true, chainLength: 16, zipQty: 1, packType: 'Polythene', packMaterial: '12x10' }),
    mdb_2: sku('CPCC102-1818', 'Plain', 'Red', '18x18', {}),
    mdb_3: sku('CPCT201-6090', 'Printed', 'Red', '60x90', { asin: 'B000000002' }),
    mdb_4: sku('CPCT202-6090', 'Printed', 'Blue', '60x90', { fabric: 'Cambric', isRuffle: true, ruffleMeters: 0.4, ruffleFabric: 'Cambric' }),
  },
  pt_masters: {
    articleType: { r0: { code: 'CUSHION', desc: 'Cushion', active: true }, r1: { code: 'TABLECOVER', desc: 'Table cover', active: true } },
    articleSubtype: { r0: { code: 'PLAIN', desc: 'Plain', parentCode: 'CUSHION' }, r1: { code: 'PRINTED', desc: 'Printed', parentCode: 'TABLECOVER' } },
    colour: { r0: { code: 'BLUE', desc: 'Blue' }, r1: { code: 'RED', desc: 'Red' } },
    size: { r0: { code: '18X18', desc: '18x18' }, r1: { code: '60X90', desc: '60x90' } },
    packOf: { r0: { code: '2', desc: '2' } }, employmentType: { r0: { code: 'JW', desc: 'Contractor' } }, department: { r0: { code: 'ST', desc: 'Stitching' } },
    fabricType: { r0: { code: 'SH62', desc: 'Sheeting 62', widthIn: 62 }, r1: { code: 'SH92', desc: 'Sheeting 92', widthIn: 92 }, r2: { code: 'CAMBRIC', desc: 'Cambric', widthIn: 44 } },
    printRule: [{ articleType: 'Table cover', subtype: 'Printed', print: true, fabric: '*', issueAs: 'cut' }],
    ruffleRule: [{ subtype: 'Printed', size: '60x90', fabric: 'Cambric', meters: 0.4 }],
    skuCode: { skc_demo: { article: 'Cushion', subtype: 'Plain', size: '18x18', base: 'CPCC' } },
    recipe: { 'cushion|plain|18x18': { articleType: 'Cushion', subtype: 'Plain', size: '18x18', fabric: 'Sheeting 62', consumption: '0.5', cuttingRequired: 'yes', isZip: 'yes', chainLength: '16' } },
    greigeRfd: { g01: { order: 1, rfd: 'Demo sheeting', greige: 'Demo grey', count: '30', constr: '60x60', gw: 63, rw: 60 } },
    vendorBook: { v01: { order: 1, name: 'Demo Cloth House', type: 'greige', phone: '9000000000', city: 'Jaipur' } },
  },
  pt_poSettings: { company: 'Demo Block Prints', address: '1 Sample Road, Jaipur', gstin: '', phone: '9000000001', email: 'demo@example.com', terms: 'Delivery in 15 days.' },
  /* what a changed SKU code moves with it */
  pt_orderBook: { o1: { sku: 'CPCC101-1818' } }, pt_cuttingData: { c1: { sku: 'CPCC101-1818' } }, pt_baseData: { b1: { sku: 'CPCC101-1818' } },
  pt_pressInventory: { p1: { sku: 'CPCC101-1818' } }, pt_qcChecks: {}, pt_qcIssuance: {}, pt_fgiLedger: {}, pt_accLedger: {},
  pt_salesOrders: {}, pt_vendorOrders: {}, pt_skuPriority: {},
  pt_customSkus: { k1: { sku: 'CPCC101-1818-X', shopName: 'Demo made to order', brand: 'CPC', articleType: 'Cushion', subtype: 'Plain', color: 'Blue', size: '18x18' } },
};
const DEMO_USAGE = { 'CPCT201-6090': { 'Order Book': 2, Cutting: 1 } };
const DEMO_AMAZON = { 'CPCC101-1818': { asin: 'B000000001' }, 'CPCC102-1818': { asin: 'B000000003' } };
