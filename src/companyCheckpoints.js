// Referencias consultadas en Alpha Spread el 17/12/2026. Son cortes fechados
// independientes del universo. Nunca se usan como etiquetas de entrenamiento.
export const references={
  "HKEX:2142": {
    "date": "2026-12-17",
    "price": 10.85,
    "currency": "HKD",
    "link": "https://www.alphaspread.com/security/hkex/2142/summary",
    "method": "dcf",
    "values": [
      10.5779,
      12.7577,
      20.4158
    ]
  },
  "HKEX:9911": {
    "date": "2026-12-17",
    "price": 8.085,
    "currency": "HKD",
    "link": "https://www.alphaspread.com/security/hkex/9911/summary",
    "method": "relative",
    "values": [
      8.7016,
      10.4937,
      12.936
    ]
  },
  "BMFBOVESPA:AZUL3": {
    "date": "2026-12-16",
    "price": 11.25,
    "currency": "BRL",
    "link": "https://www.alphaspread.com/security/bovespa/azul3/summary",
    "method": "dcf",
    "values": [
      100.2466,
      117.8398
    ]
  },
  "SZSE:003010": {
    "date": "2026-12-16",
    "price": 32.91,
    "currency": "CNY",
    "link": "https://www.alphaspread.com/security/szse/003010/summary",
    "method": "blend",
    "values": [
      61.7667,
      81.6225,
      111.0898
    ]
  },
  "NASDAQ:KLIC": {
    "date": "2026-12-16",
    "price": 59.41,
    "currency": "USD",
    "link": "https://www.alphaspread.com/security/nasdaq/klic/summary",
    "method": "relative",
    "values": [
      59.5848,
      63.9273,
      67.9121
    ]
  },
  "NYSE:RDDT": {
    "date": "2026-12-16",
    "price": 97.84,
    "currency": "USD",
    "link": "https://www.alphaspread.com/security/nyse/rddt/summary",
    "method": "dcf",
    "values": [
      70.2967,
      160.6296,
      353.2572
    ]
  }
};
export const azulDCF={
  "date": "2026-11-28",
  "equity": 43430795223.51189,
  "perShare": 117.83981020229248,
  "periods": [
    [
      "2025",
      12670242396.087397,
      0.25,
      0.9586139304550622
    ],
    [
      "2026",
      11805614674.1071,
      1,
      0.8095034035256394
    ],
    [
      "2027",
      10758090150.758863,
      1,
      0.6835867281925684
    ],
    [
      "2028",
      9137042910.13046,
      1,
      0.5772561460839118
    ],
    [
      "2029",
      7185721821.575717,
      1,
      0.48746507860489097
    ],
    [
      "2030",
      5208714071.4670315,
      1,
      0.4116408365182326
    ],
    [
      "2031",
      3576416700.428692,
      1,
      0.34761090737901756
    ],
    [
      "2032",
      3080389055.820728,
      1,
      0.29354070881524874
    ]
  ]
};
export const netCapexPV = azulDCF.periods.reduce((sum,[,net,fraction,discount])=>sum+net*fraction*discount,0);
export const azulSensitivity = fraction => azulDCF.perShare*(1-(1-fraction)*netCapexPV/azulDCF.equity);
