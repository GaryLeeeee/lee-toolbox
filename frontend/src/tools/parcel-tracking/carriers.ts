interface Carrier {
  code: string
  name: string
  officialUrl: string
  pattern?: RegExp
  inlineTrackingUrl?: (trackingNumber: string) => string
}

const emsTrackingUrl = 'https://www.ems.com.cn/queryList'

export const carrierGroups: { label: string; options: Carrier[] }[] = [{
  label: '国内常用',
  options: [
    {
      code: 'shunfeng',
      name: '顺丰速运',
      officialUrl: 'https://www.sf-express.com/chn/sc/waybill/list',
      pattern: /^SF\d{10,16}$/i,
      inlineTrackingUrl: number => `https://www.sf-express.com/chn/sc/waybill/waybill-detail/${encodeURIComponent(number)}`,
    },
    // 79 开头的 14 位单号和字母前缀都只作为识别提示。
    {
      code: 'zhongtong',
      name: '中通快递',
      officialUrl: 'https://www.zto.com/check',
      pattern: /^(?:ZTO\d{10,20}|79\d{12})$/i,
      inlineTrackingUrl: number => `https://www.zto.com/check/detail?waybills=${encodeURIComponent(number)}`,
    },
    {
      code: 'yuantong',
      name: '圆通速递',
      officialUrl: 'https://www.yto.net.cn/ytoExpress/waybill/search/',
      pattern: /^YT\d{10,18}$/i,
      inlineTrackingUrl: number => `https://www.yto.net.cn/ytoExpress/waybill/waybillDetail?mailNo=${encodeURIComponent(number)}`,
    },
    { code: 'shentong', name: '申通快递', officialUrl: 'https://www.sto.cn/pc' },
    { code: 'yunda', name: '韵达快递', officialUrl: 'https://www.yundaex.com/cn/' },
    { code: 'jtexpress', name: '极兔速递', officialUrl: 'https://www.jtexpress.com.cn/track', pattern: /^JT\d{10,18}$/i },
    { code: 'jd', name: '京东物流', officialUrl: 'https://www.jdl.com/orderSearch/', pattern: /^JD\d{10,18}$/i },
    { code: 'ems', name: 'EMS', officialUrl: emsTrackingUrl },
    { code: 'youzhengguonei', name: '邮政快递包裹', officialUrl: emsTrackingUrl },
    { code: 'debangkuaidi', name: '德邦快递', officialUrl: 'https://www.deppon.com/track/ordertrack' },
    { code: 'danniao', name: '丹鸟速递（原菜鸟速递）', officialUrl: 'https://danniao.sto.cn/' },
  ],
}, {
  label: '国际快递',
  options: [
    { code: 'dhlen', name: 'DHL', officialUrl: 'https://www.dhl.com/cn-zh/home/tracking.html' },
    { code: 'ups', name: 'UPS', officialUrl: 'https://www.ups.com/track?loc=zh_CN', pattern: /^1Z[A-Z0-9]{16}$/i },
    { code: 'fedex', name: 'FedEx', officialUrl: 'https://www.fedex.com/zh-cn/tracking.html' },
    { code: 'usps', name: 'USPS', officialUrl: 'https://www.usps.com/manage/', pattern: /^(?:9[2345]\d{20}|[A-Z]{2}\d{9}US)$/i },
    { code: 'emsguoji', name: 'EMS 国际件', officialUrl: emsTrackingUrl, pattern: /^E[A-Z]\d{9}CN$/i },
  ],
}]

export const carriers = carrierGroups.flatMap(group => group.options)

export function detectCarrier(trackingNumber: string) {
  const matches = carriers.filter(carrier => carrier.pattern?.test(trackingNumber))
  return matches.length === 1 ? matches[0] : undefined
}
