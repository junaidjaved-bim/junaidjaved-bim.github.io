/* data-center.js: page 16, the 10 MW data center. The cameras of the project, the cases of "if a part fails", and the page that drives them.
   From 1100 px the text stands on the left and one live stage on the right; the stage follows the block in the middle of the window. Below that, without WebGL and without scripts every block shows its own still.
   The drawing itself is facility.js; it is loaded only when the reader comes near (or asks for it). */
(function (root) {
  'use strict';
  var doc = document;

  // cameras. box = x0,y0,z0,x1,y1,z1 in metres; look = layer:style; tags = x,y,z,text,class (l: the text stands to the left)
  var SHELL = 'slab:ghost ext:line w120:ghost w60:ghost ';
  var RACKS = 'rack:faint rackl:faint ';
  var FAINT = 'slab:ghost ext:ghost w120:faint w60:faint rack:faint rackl:faint crah:faint chiller:faint pump:faint cdu:faint pwra:faint pwrb:faint busa:faint busb:faint gena:faint genb:faint';
  var HERO = 'slab:line ext:bright w120:line w60:ghost rack:line rackl:line crah:lit chiller:lit pump:lit cdu:lit chws:lit chwr:lit lcs:lit lcr:lit busa:lit busb:lit pwra:lit pwrb:lit gena:lit genb:lit traya:lit trayb:lit fpump:lit tel:lit fw:ghost water:ghost yard:ghost road:faint fence:faint';
  var SITE = [-66, -42, 0, 210, 96, 0], HOUSE = [-24, 0, 0, 152, 54, 3];
  var VIEWS = {
    all: { yaw: 52, pitch: 30, box: [-24, -24, 0, 192, 78, 8], cut: 2.6, look: SHELL + 'rack rackl crah chiller:bright pump cdu busa busb pwra pwrb gena:bright genb:bright chws chwr fpump traya:ghost trayb:ghost tel fw:ghost water:ghost road:faint fence:faint yard:faint',
    tags: [[64, -17.5, 3.8, 'Generators A'], [64, 71.5, 3.8, 'Generators B'], [174, 27, 0, 'Chiller yard'], [48, 27, 2.6, 'Four data halls']] },
    stack: { tight: true, stem: -11, yaw: -40, pitch: 20, box: [-30, 0, 0, 160, 54, 142], cut: 2.4, look: 'slab:line ext:line w120:ghost w60:ghost rack:line rackl:line col:lit raft:lit sec:line crah:lit pump:lit cdu:lit chws:lit chwr:lit lcs:lit lcr:lit busa:lit busb:lit pwra:lit pwrb:lit traya:lit trayb:lit fw:lit pa:lit head:lit tel:lit light:lit', lift: 'crah:26 pump:26 cdu:26 chws:26 chwr:26 lcs:26 lcr:26 busa:52 busb:52 pwra:52 pwrb:52 traya:52 trayb:52 fw:76 pa:76 head:76 tel:98 light:116 col:134 raft:134 sec:134',
    tags: [[-24, 54, 141.8, 'Structure'], [-24, 54, 119, 'Lighting'], [-24, 54, 102, 'Telecom'], [-24, 54, 80, 'Fire'], [-24, 54, 55, 'Power'], [-24, 54, 29, 'Cooling'], [-24, 54, 2.4, 'Building']] },
    // C
    site: { yaw: 58, pitch: 44, box: SITE, cut: 3, fit: .96, look: 'fence:bright road:line yard:line slab:line ext:bright w120:ghost w60:ghost chiller:lit gena:lit genb:lit fpump:lit pwra:ghost pwrb:ghost',
    tags: [[-66, 34, 3, 'Truck gate'], [64, -17.5, 3.8, 'Generators A'], [64, 71.5, 3.8, 'Generators B'], [174, 27, 0, 'Chiller yard'], [147, -19, 5, 'Fire tanks']] },
    under: { yaw: 58, pitch: 44, box: SITE, cut: 3, fit: .96, clip: [0, 0, 1, .06, -9], look: 'fence:line road:faint yard:faint slab:ghost ext:line foot:faint storm:lit fw:lit water:lit drain:lit traya:lit trayb:lit tel:lit fuel:lit',
    tags: [[-46, -7, 0, '11 kV A'], [-46, 61, 0, '11 kV B'], [149, 69.5, 0, 'Storm water tank'], [59, -33, 0, 'Fuel filling'], [176, -25.3, -2.1, 'Fire ring main', 'l']] },
    // A
    rooms: { yaw: 58, pitch: 50, box: HOUSE, cut: 1.6, fit: .95, look: 'ext:bright w120:line w60:line door:lit room2:lit',
    tags: [[16, 27, 0, 'Hall 1'], [48, 27, 0, 'Hall 2'], [80, 27, 0, 'Hall 3'], [112, 27, 0, 'Hall 4'], [43, 6, 0, 'Electrical A'], [85, 48, 0, 'Electrical B'], [-13, 27, 0, 'Staff, deliveries']] },
    bay1: { yaw: 58, pitch: 36, box: [0, 0, 0, 32, 54, 6], clip: [1, 0, 0, 32.06, -.06], cut: 2.2, look: 'slab:line ext:bright w120:line w60:line door:line col:line rack:line crah:lit busa:lit busb:lit pwra:lit pwrb:lit chws:lit chwr:lit tel:lit fw:ghost traya:ghost trayb:ghost',
    tags: [[16, 27, 2.6, 'Data hall'], [8, 6, 2.4, 'Electrical room A'], [25.6, 5.4, 2.2, 'Batteries A'], [24, 48, 2.4, 'Electrical room B'], [6.4, 48.6, 2.2, 'Batteries B']] },
    // S
    steel: { yaw: 60, pitch: 24, box: [-24, 0, -1, 152, 54, 9], clip: [0, 1, 0, 56, -2], cut: 0, look: 'slab:ghost col:lit foot:line raft:lit sec:line', tags: [[64, 27, 7.8, '24 m span over each hall'], [152, 0, 0, 'Grid of 8 m']] },
    bay: { yaw: 38, pitch: 14, box: [-1, -1, -1.2, 17, 16, 8.8], cut: 0, clip: [1, 0, 0, 17.2, -1.2], look: 'slab:ghost col:bright foot:bright raft:bright sec:line', tags: [[8, 6, 7.8, 'Main beam'], [16, 0, 3.4, 'Concrete column'], [16, 0, -.5, 'Pad footing', 'l']] },
    // M
    cool: { yaw: 56, pitch: 34, box: [-24, 0, 0, 192, 54, 6], cut: 2.2, look: SHELL + RACKS + 'crah:lit chiller:lit pump:lit cdu:lit chws:lit chwr:lit lcs:lit lcr:lit yard:faint',
    tags: [[174, 9, 2.6, 'Chillers, bank A'], [174, 45, 2.6, 'Chillers, bank B'], [145.5, 9, 3, 'Pump room A'], [145.5, 45, 3, 'Pump room B'], [112, 27, 2.4, 'Hall 4, liquid-cooled'], [16, 27, 2.4, 'Hall 1, air-cooled']] },
    yard: { yaw: 40, pitch: 26, box: [156, 0, 0, 192, 54, 5], cut: 2, look: SHELL + 'chiller:lit chws:lit chwr:lit ats:lit yard:ghost pump:lit valve:lit', tags: [[174, 9, 2.6, 'Bank A'], [174, 45, 2.6, 'Bank B'], [162, 27, 0, 'Crane lane, 16 m'], [190.9, 34, 5.1, 'Pipe bridge']] },
    pump: { yaw: 30, pitch: 28, box: [138, 0, 0, 152, 12, 5.4], cut: .4, look: SHELL + 'pump:lit chws:lit chwr:lit valve:lit', tags: [[142.1, 2.6, 4.2, 'Buffer tanks'], [145.5, 9, 1.8, 'Three pumps, 92 L/s each'], [139.6, 11.9, 4.4, 'To the halls']] },
    hall4: { yaw: 30, pitch: 32, box: [96, 15, 0, 128, 39, 3.6], cut: .4, look: SHELL + 'rackl:line crah:lit cdu:lit lcs:lit lcr:lit chws:lit chwr:lit', tags: [[124.8, 22.4, 2.2, 'Coolant unit'], [112, 30.2, 2.9, 'Coolant loop'], [99.2, 31.6, 2.2, 'Coolant unit'], [112, 22.9, 2.3, 'Liquid-cooled racks']] },
    vent: { yaw: 48, pitch: 34, box: [-24, 10, 0, 44, 46, 9], cut: 1.6, look: SHELL + RACKS + 'vent:lit smoke:lit', tags: [[-12, 27, 9.4, 'Roof air units'], [20, 40.5, 8.6, 'Smoke fan, hall 1'], [16, 13.5, 6.2, 'Fresh air to the halls']] },
    // E
    power: { yaw: -90, pitch: 33, box: [-24, -24, 0, 152, 78, 4], cut: 2.2, look: SHELL + RACKS + 'busa:lit busb:lit pwra:lit pwrb:lit gena:lit genb:lit traya:lit trayb:lit yard:faint',
    tags: [[14, -17.5, 3.8, 'Generators A'], [14, 71.5, 3.8, 'Generators B'], [-8, 1.8, 2.4, '11 kV board A'], [-8, 52.2, 2.4, '11 kV board B', 'l'], [48, 27, 2.6, 'Over every row: B above A']] },
    gens: { yaw: 58, pitch: 22, box: [20, -28, 0, 62, 12, 5], cut: 2.2, look: SHELL + 'gena:lit traya:lit pwra:lit yard:ghost fuel:lit rack:faint busa:lit', tags: [[34, -17.5, 3.8, 'Generator, 2,750 kW', 'l'], [42, -3, 2.9, 'Transformer']] },
    suite: { yaw: 24, pitch: 40, box: [0, -5, 0, 32, 12, 3], cut: .4, look: SHELL + 'pwra:lit traya:lit yard:ghost', tags: [[10, -3, 1.3, '1  Transformer'], [8, 1.7, 2.4, '2  Switchboard'], [5, 5.7, 2.2, '3  Two UPS', 'l'], [25.6, 4.2, 2.2, '4  Batteries'], [8.6, 9.4, 2.4, '5  Output board', 'l']] },
    hall: { yaw: 30, pitch: 32, box: [0, 15, 0, 32, 39, 3.6], cut: .4, look: SHELL + 'rack:line busa:lit busb:lit traya:lit trayb:lit', tags: [[24, 22.9, 2.95, 'Busway A and busway B'], [16, 36.9, 2.2, 'Eight rows of 32 racks']] },
    light: { yaw: 52, pitch: 46, box: HOUSE, cut: 1.2, look: SHELL + RACKS + 'light:lit earth:dots', tags: [[48, 27, 4, 'Light above the aisles'], [.1, 5.9, .5, 'Earth bars', 'l']] },
    // P
    water: { yaw: 56, pitch: 40, box: [-50, -30, 0, 200, 84, 2], cut: 1.4, look: SHELL + RACKS + 'water:lit drain:lit storm:lit pump:ghost chiller:ghost road:faint yard:faint', tags: [[51, -24.7, 0, 'Water main'], [142, 21.8, 2, 'Water treatment', 'l'], [149, 69.5, 0, 'Storm water tank'], [-40, 26, 0, 'Foul drain'], [58.8, 62.3, 0, 'Roof water']] },
    // F
    fire: { yaw: 52, pitch: 40, box: [-46, -38, 0, 196, 92, 3], fit: .96, cut: 1.6, look: SHELL + RACKS + 'fw:lit pa:lit head:lit fpump:lit', tags: [[147, -19, 5, 'Two water tanks', 'l'], [152, -8, 3, 'Pump house'], [48, 12.4, 3.6, 'Fire main in both corridors'], [16, 26.8, 3.85, 'Sprinklers, hall 1']] },
    compart: { yaw: 52, pitch: 44, box: HOUSE, cut: 2.4, look: 'slab:ghost ext:line w120:lit w60:lit w0:line door:lit ' + RACKS, tags: [[62.6, 2, 2.4, 'Protected passage A'], [65.4, 52, 2.4, 'Protected passage B'], [96, 27, 2.4, '120-minute walls'], [144, 33, 2.4, '60-minute wall']] },
    detect: { yaw: 52, pitch: 46, box: HOUSE, cut: 1.2, look: SHELL + RACKS + 'detect:dots gas:lit', tags: [[93.9, 3.7, 2, 'Gas cylinders', 'l'], [52, 38.75, 1.4, 'Smoke detection in all halls']] },
    // T
    tele: { yaw: -58, pitch: 36, box: [-46, 0, 0, 152, 54, 6], cut: 2.2, look: SHELL + 'rack:ghost rackl:ghost tel:lit', tags: [[-40, 2, 0, 'Fibre ducts A'], [-40, 52, 0, 'Fibre ducts B'], [-19, 8.4, 2.4, 'Core room A'], [-19, 45.6, 2.4, 'Core room B'], [52, 12.9, 5.6, 'Route A'], [52, 41.1, 5.6, 'Route B']] },
    rack: { yaw: 28, pitch: 20, box: [10, 25, 0, 21, 32, 3.3], clip: [0, 1, 0, 39.2, 21.4], cut: .3, look: 'slab:ghost rack:bright crah:lit busa:lit busb:lit tel:lit', tags: [[20, 28.7, 2.65, 'Busway A'], [13.5, 31.1, 2.95, 'Busway B'], [4.4, 32, 3.5, 'Fibre']] },
    // X
    secure: { yaw: 58, pitch: 44, box: [-66, -42, 0, 210, 96, 3], cut: 1.2, fit: .96, look: SHELL + RACKS + 'sec2:dots bms:dots fence:lit road:faint', tags: [[-66, 34, 3, 'Truck gate'], [72, -41, 3, 'Fence cameras']] },
    bms: { yaw: 52, pitch: 46, box: HOUSE, cut: 1.2, look: SHELL + RACKS + 'bms:dots', tags: [[125.7, 6, 2, 'Controls room A'], [2.3, 48, 2, 'Controls room B']] },
    // Z
    corridor: { yaw: 24, pitch: 10, box: [16, 12, 0, 34, 15, 6.6], clip: [0, 1, 0, 15.05, 11.95], cut: 99, look: 'slab:line col:line raft:line traya:lit trayb:lit chws:lit chwr:lit fw:lit pa:lit tel:lit water:lit vent:lit drain:lit light:lit door:line', tags: [] },   // its table is the colour key: names would lie on the neighbour of the service they mean
    // one rack
    way1: { yaw: -40, pitch: 38, box: [-30, -8, 0, 170, 62, 4], cut: .6, look: FAINT, ways: 'a1 b1 s1 c1 r1', tags: [[15.6, 28.7, 2.2, 'The rack, hall 1']] },
    way4: { yaw: -40, pitch: 38, box: [-30, -8, 0, 170, 62, 4], cut: .6, look: FAINT, ways: 'a4 b4 s4 l4 m4 r4', tags: [[112.4, 28.7, 2.3, 'The rack, hall 4']] },
    // if a part fails
    iff: { yaw: -90, pitch: 33, box: [-24, -24, 0, 152, 78, 4], cut: 1.6, look: SHELL + RACKS + 'busa:ghost busb:ghost pwra:line pwrb:line gena:line genb:line traya:ghost trayb:ghost yard:faint', tags: [[14, -17.5, 3.8, 'Side A'], [14, 71.5, 3.8, 'Side B']] },
    ifc: { yaw: 40, pitch: 34, box: [130, 0, 0, 192, 54, 5], cut: 1.6, look: 'slab:ghost ext:line w120:ghost w60:ghost rack:faint rackl:faint crah:line chiller:line pump:line cdu:line chws:ghost chwr:ghost lcs:ghost lcr:ghost yard:faint', tags: [[174, 9, 2.6, 'Chillers, bank A'], [174, 45, 2.6, 'Chillers, bank B'], [142.1, 2.6, 5, 'Pump room A', 'l'], [142.1, 51.4, 5, 'Pump room B', 'l']] },
    ifbay: { yaw: 58, pitch: 38, box: [0, -5, 0, 32, 59, 4], clip: [1, 0, 0, 32.06, -.06], cut: 1.8, look: SHELL + RACKS + 'busa:line busb:line pwra:line pwrb:line traya:ghost trayb:ghost', tags: [[8, 6, 2.4, 'Side A'], [24, 48, 2.4, 'Side B'], [16, 27, 2.4, 'Hall 1']] },
    ifhall: { yaw: 30, pitch: 32, box: [96, 15, 0, 128, 39, 3.6], cut: .8, look: SHELL + 'rackl:line crah:line cdu:line lcs:line lcr:line chws:ghost chwr:ghost', tags: [[124.8, 22.4, 2.2, 'Coolant unit'], [112, 30.2, 2.9, 'Coolant loop'], [99.2, 31.6, 2.2, 'Coolant unit'], [112, 22.9, 2.3, 'Liquid-cooled racks']] },
    ifpipe: { yaw: 34, pitch: 38, box: [0, 0, 0, 64, 54, 5], cut: 1.6, look: SHELL + RACKS + 'crah:line chws:line valve:line room:line', tags: [[32, 14.35, 4.4, 'Closed section, 31.5 m'], [32, 39.65, 4.4, 'North pipe, in use']] },
    iffire: { yaw: 75, pitch: 36, box: [143, -23, 0, 156, -5, 3], cut: 2.2, look: 'slab:line ext:line w120:ghost fpump:line fw:ghost water:ghost yard:faint road:faint', tags: [[143.5, -19, 5, 'Tank 1'], [150.5, -19, 5, 'Tank 2'], [148.6, -11, 1.6, 'Electric pump'], [150.9, -11, 1.8, 'Diesel pump']] },
    // along the corridor, the roof water, an air unit gallery, a battery room
    inside: { yaw: 90, pitch: 1.2, box: [46, 12.05, 2.9, 47, 14.95, 6.45], fov: 70, fit: 1.18, haze: .8, clip: [1, 0, 0, 46.8, -30], cut: 99, look: 'slab:line w120:line w60:ghost col:line raft:line sec:ghost door:line traya:lit chws:lit chwr:lit fw:lit pa:lit tel:lit water:lit vent:lit',
    tags: [[46, 14.1, 6.2, 'Fresh air 6.20 m'], [46.6, 12.75, 5.98, 'Power 5.95 m', 'l'], [46.2, 12.75, 5.6, 'Fibre 5.60 m', 'l'], [46.7, 14.35, 4.6, 'Chilled water 4.40 m'], [46.7, 12.45, 3.68, 'Fire water 3.60 m', 'l']] },
    rain: { yaw: 142, pitch: 24, box: [60, 46, -3, 196, 84, 9], cut: 99, look: 'slab:ghost ext:line roof:ghost storm:lit road:faint yard:faint foot:faint',
    tags: [[112, 54.4, 8.1, '22 pipes down the outside walls'], [100, 62.3, -2.6, 'Drain DN450'], [149, 69.5, -2.6, 'Buried tank 900 m³'], [187, 69.5, -4.4, 'Outlet DN225']] },
    crah: { yaw: 34, pitch: 26, box: [0, 15, 0, 9, 39, 4.6], cut: 2.4, look: 'slab:line ext:line w120:ghost w60:ghost rack:faint crah:lit chws:lit chwr:lit valve:lit traya:ghost trayb:ghost',
    tags: [[3.2, 22.4, 3.2, 'Air unit 350 kW'], [2.3, 24.7, 4.8, 'Valve'], [2.3, 29.3, 4.8, 'Valve'], [2.3, 36, 4.4, 'Supply 18 °C'], [1.6, 20, 5, 'Return 28 °C', 'l']] },
    batt: { yaw: 30, pitch: 34, box: [18.6, 0, 0, 32, 12, 4.4], cut: .6, look: 'slab:ghost w120:ghost w60:ghost ext:ghost pwra:lit pa:lit head:lit smoke:lit detect:lit room:lit',
    tags: [[27.65, 6.5, 2.2, 'Seven battery groups'], [25.6, 4.84, 3.9, 'Water sprinklers', 'l'], [25.6, .45, 3.8, 'Exhaust fan'], [23.4, 11.75, 1.8, 'Battery gas panel']] },
    unit: { yaw: -40, pitch: 44, box: [0, 15, 0, 7, 27, 4], cut: 2.4, look: 'slab:line ext:line w120:ghost w60:ghost rack:faint crah:line chws:ghost chwr:ghost valve:ghost', tags: [[3.2, 17.8, 3.2, 'CRAH-H1-W-01']] },
    // the title picture and the cards
    hero: { yaw: 50, pitch: 33, box: [-24, -20, 0, 192, 74, 5], cut: 2.4, fov: 30, fit: .95, look: HERO + ' fence:off road:ghost' } };
  var WAYS = [{ name: 'a1', color: 'ff9f45' }, { name: 'b1', color: '35c9c3' }, { name: 's1', color: '4d9bff' }, { name: 'c1', color: 'f2f0eb' }, { name: 'r1', color: '9fd3ff' }, { name: 'ga', color: 'ff9f45' }, { name: 'gb', color: '35c9c3' }, { name: 'a4', color: 'ff9f45' }, { name: 'b4', color: '35c9c3' }, { name: 's4', color: '4d9bff' }, { name: 'l4', color: '9a78ff' }, { name: 'm4', color: 'c9b6ff' }, { name: 'r4', color: '9fd3ff' }];

  // what lights up when a part fails. Every case names the parts that are lost (red) and the parts that take over (white)
  function layer(p) { return root.Facility.layers[p.layer]; }
  function side(p) { return { traya: 1, trayb: 2, pwra: 1, pwrb: 2, gena: 1, genb: 2, busa: 1, busb: 2 }[layer(p)] || 0; }
  function is(p, names) { return p.run === undefined && (' ' + names + ' ').indexOf(' ' + p.type + ' ') >= 0; }
  function on(p, start) { return p.run !== undefined && p.run.indexOf(start) === 0; }
  var CASES = {
    feeder: { lost: function (p) { return on(p, 'Utility feeder A'); }, take: function (p) { return is(p, 'GEN-A GS-A FTK-A UPS-A BAT-A') || side(p) === 1 && is(p, 'MUPS MBAT') || on(p, 'Generator duct bank A') || on(p, 'GS-A to MV-A'); } },
    side: { lost: function (p) { return side(p) === 1; }, take: function (p) { return side(p) === 2; } },
    ups: { lost: function (p) { return is(p, 'UPS-A') && p.n === 0; }, take: function (p) { return p.x > 0 && p.x < 32 && is(p, 'TX-H-B MSB-B UPS-B UOB-B BUS-B') || on(p, 'Row feeders hall 1 B') || on(p, 'Busduct TX-H1-B'); } },
    battery: { lost: function (p) { return is(p, 'BAT-A') && p.n < 7; }, take: function (p) { return is(p, 'BAT-B') && p.n < 7; } },
    gen: { lost: function (p) { return is(p, 'GEN-A') && p.n === 2; }, take: function (p) { return is(p, 'GEN-A') && p.n !== 2; } },
    chiller: { lost: function (p) { return is(p, 'CH') && p.n < 2; }, take: function (p) { return is(p, 'CH') && p.n > 1; } },
    pump: { lost: function (p) { return layer(p) === 'pump' && p.x > 137 && p.y < 20; }, take: function (p) { return layer(p) === 'pump' && p.x > 137 && p.y > 35; } },
    cdu: { lost: function (p) { return is(p, 'CDU') && p.n === 0; }, take: function (p) { return is(p, 'CDU') && p.n === 2; } },
    pipe: { lost: function (p) { return on(p, 'CHWS tanks A and south corridor main') && p.x > 16.2 && p.x < 47.8 && p.y > 14 && p.y < 15 || is(p, 'RCU') && (p.n === 1 || p.n === 4) || is(p, 'FCU') && p.n < 2; },
      take: function (p) { return on(p, 'CHWS tanks B and north corridor main') || on(p, 'CHWS gallery 1 East') || on(p, 'CHWS gallery 2 West') || is(p, 'RCU') && (p.n === 0 || p.n === 5); } },
    firepump: { lost: function (p) { return is(p, 'FP-E'); }, take: function (p) { return is(p, 'FP-D'); } },
    gen2: { lost: function (p) { return side(p) === 1 || on(p, 'Utility feeder B') || is(p, 'GEN-B') && p.n === 2; }, take: function (p) { return is(p, 'GEN-B'); } },
    bank: { lost: function (p) { return is(p, 'CH') && p.y < 27; }, take: function (p) { return is(p, 'CH') && p.y > 27; } },
    loop: { lost: function (p) { return is(p, 'CDU') && (p.n === 0 || p.n === 2) || is(p, 'RCK-H4') && p.y < 27 || on(p, 'Hall 4 coolant') && p.run.indexOf('pod 2') > 0; }, take: function () { return false; } },
    tank: { lost: function (p) { return is(p, 'FWT') && p.n === 0; }, take: function (p) { return is(p, 'FWT') && p.n === 1; } }
  };
  // one single part held up to the light: the rack that is followed, the unit of the data sheet
  var ONE = { rack1: ['RCK', 143], rack4: ['RCK-H4', 40], unit: ['CRAH', 5] };
  var RED = ['ff4538'], WHITE = ['f2f0eb'], PICK = ['ffffff', 1, 2.4];
  function painter(key, chosen) {
    var c = CASES[key], o = ONE[key]; if (!c && !o && !chosen) return null;
    return function (p) { return chosen && chosen(p) ? 3 : c ? c.lost(p) ? 1 : c.take(p) ? 2 : 0 : o && is(p, o[0]) && p.n === o[1] ? 3 : 0; };
  }
  root.DataCenter = { views: VIEWS, ways: WAYS, cases: CASES, one: ONE, show: function (F, view, key, now) { F.go(view, now); F.ways((VIEWS[view].ways || '').split(' ')); F.mark(painter(key), [RED, WHITE, PICK]); } };

  /* ---------- the page ---------- */
  var walk = doc.getElementById('walk'); if (!walk) return;
  var $ = function (q, r) { return (r || walk).querySelector(q); }, $$ = function (q, r) { return [].slice.call((r || walk).querySelectorAll(q)); };
  var stage = $('.dc-stage'), host = $('.dc-view', stage), poster = $('.dc-poster', stage), now = $('.dc-now', stage), hint = $('.dc-hint', stage), load = $('.dc-load', stage), note = $('.dc-note', stage), card = $('.dc-card', stage), hold = $('[data-dc="pause"]', stage), lost = $('.dc-lost', stage), help = $('.dc-khint', stage);
  var blocks = $$('.dc-text [data-view]'), keys = $$('.dc-keys a'), wide = root.matchMedia('(min-width: 1099.02px)'), calm = root.matchMedia('(prefers-reduced-motion: reduce)');
  var F = null, live = false, begun = false, cur = blocks[0], shown = { view: '', key: '' }, chosen = null, timer = 0, first = { src: poster.getAttribute('src'), srcset: poster.getAttribute('srcset'), alt: poster.alt };

  function part(b) { return b.closest('.dc-ch, section[data-sname]'); }
  function text(b) { return b.getAttribute('data-name') || (part(b) && part(b).getAttribute('data-name')) || ''; }

  // the block in the middle of the window is the one that counts (the head of a chapter counts as its first block). The stage follows it a moment later, so that a quick scroll does not make it jump about
  function take(b, at) {
    if (!b) return; var p = part(b), id = p && p.id; if (b !== cur || at) { if (cur) cur.classList.remove('is-now'); cur = b; }
    b.classList.add('is-now');
    keys.forEach(function (a) { if (!wide.matches && stage.contains(a)) return; var y = a.getAttribute('href') === '#' + id; if (y) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    $$('.dc-if button').forEach(function (n) { n.setAttribute('aria-pressed', String(b.contains(n))); });
    if (!wide.matches) return;
    clearTimeout(timer); if (at) show(b); else timer = setTimeout(show, 140, b);
  }
  function show(b) {
    if (walk.classList.contains('is-flat')) return; var v = b.getAttribute('data-view'), k = b.getAttribute('data-case') || '', q = part(b), l = q && q.getAttribute('data-letter');
    now.innerHTML = ''; if (l) { var i = doc.createElement('b'); i.textContent = l; now.appendChild(i); } now.appendChild(doc.createTextNode(text(b)));
    stage.classList.toggle('is-case', !!CASES[k]);
    if (!live) { if (F) F.set({ view: v }); still(b); shown.view = ''; return; }
    if (shown.view === v && shown.key === k) return;
    unpick(); if (shown.view !== v) { F.go(v); lit(VIEWS[v].ways || ''); }
    shown = { view: v, key: k }; paint(); says(b);
  }
  // a screen reader hears what the model shows: the words of the still of this block
  function says(b) { var im = b && $('.dc-still img', b); poster.alt = im ? im.alt : b && text(b) || first.alt; }
  // the lines of a way, and the pause button in every view where light moves
  function lit(w) { F.ways(w ? w.split(' ') : []); if (hold) hold.hidden = !F.moves(); }
  function paint() { F.mark(painter(shown.key, chosen), [RED, WHITE, PICK]); }
  // no live model yet (or none at all): the stage shows the still of the block
  function still(b) {
    var im = null, i = blocks.indexOf(b); while (i > 0 && !im) im = $('.dc-still img', blocks[i--]); var s = im ? { src: im.getAttribute('src'), srcset: im.getAttribute('srcset'), alt: im.alt } : first;
    if (poster.getAttribute('src') !== s.src) { poster.setAttribute('srcset', s.srcset); poster.setAttribute('src', s.src); } poster.alt = s.alt;
  }
  // a head belongs to the first block of its chapter, a decision or a drawing to the block above it
  function before(n) { var q = part(n), r = $('[data-view]', q); blocks.forEach(function (b) { if (part(b) === q && (b.compareDocumentPosition(n) & 4)) r = b; }); return r; }
  if ('IntersectionObserver' in root) {
    // the last mark above the middle of the window counts: so a jump into the gap between two of them finds its block too
    var marks = $$('.dc-text [data-view], .dc-h, .dc-ph, .dc-ifs, .dc-b.is-text'), find = function (en) {
      var r = en && en.length && en[0].rootBounds, y = (r ? r.bottom : root.innerHeight * .501) + .1, b = null;
      marks.forEach(function (m) { var q = m.getBoundingClientRect(); if (q.height && q.top <= y) b = m; });
      take(!b ? blocks[0] : b.hasAttribute('data-view') ? b : before(b));   // above the first mark: the whole building, no letter
    }, line = new IntersectionObserver(find, { rootMargin: '-50% 0px -49.9% 0px' });
    marks.concat($('.dc-text')).forEach(function (m) { line.observe(m); }); root.addEventListener('hashchange', function () { find(); });
  }

  /* ---------- the live model ---------- */
  function start() {
    if (begun) return; begun = true; note.hidden = true; load.setAttribute('aria-disabled', 'true'); load.textContent = 'Loading the 3D model…';
    var s = doc.createElement('script'); s.src = '../assets/facility.js?v=20261223a'; s.onerror = function () { failed(new Error('script')); };
    s.onload = function () {
      if (!wide.matches && host.clientWidth < 1.1 * host.clientHeight) { VIEWS.stack.fit = .76; VIEWS.rooms.fit = .82; }   // a square stage on a phone: the cables at both ends stay in the picture, and the plan stands free of the words
      F = root.Facility.mount(host, { src: host.getAttribute('data-facility'), views: VIEWS, view: wide.matches ? cur.getAttribute('data-view') : 'stack', ways: WAYS, labels: $('.dc-tags', host), avoid: [now, hint, lost, help], over: [card], drag: true, force: true, now: true, fade: calm.matches ? 0 : 450, onError: failed });
    };
    doc.head.appendChild(s);
  }
  host.addEventListener('ready', function () {
    var had = doc.activeElement === load; live = true; stage.classList.add('is-live'); load.hidden = true; hint.hidden = false;
    host.setAttribute('tabindex', '0'); host.setAttribute('role', 'application'); host.setAttribute('aria-label', '3D model of the data center. Arrow keys turn it, plus and minus zoom, 0 goes back to the view, Enter reads the part in the middle.'); shown = { view: F.state().view, key: '' }; if (had) host.focus({ preventScroll: true });
    if (wide.matches) { $$('.dc-if .dc-if-t').forEach(button); shown.view = ''; take(cur, true); } else { none(); lit(''); label(); }
  });
  // the graphics card takes its memory back for a moment: the picture of the block stands in
  host.addEventListener('webglcontextlost', function () { if (!live) return; if (wide.matches) still(cur); stage.classList.add('is-lost'); }, true);
  host.addEventListener('webglcontextrestored', function () { stage.classList.remove('is-lost'); }, true);
  var words = load.textContent, said = note.textContent;
  function failed(e) {
    var net = e && (e instanceof TypeError || /^(HTTP|script)/.test(e.message)); var had = doc.activeElement === load; F = null; live = false; note.hidden = false;
    note.textContent = net ? 'The 3D model did not load. Every part below has its own picture.' : said;
    if (net && !wide.matches) { begun = false; load.removeAttribute('aria-disabled'); load.textContent = words; load.hidden = false; return; }   // a weak line: the button comes back for another try
    stage.classList.remove('is-live', 'is-lost', 'is-case'); load.hidden = true; hint.hidden = true; host.removeAttribute('tabindex'); if (had) { note.tabIndex = -1; note.focus({ preventScroll: true }); }
    // wide windows go back to one column, where every block has its own still; the block that is being read stays where it is
    var y = cur && wide.matches ? cur.getBoundingClientRect().top : null; walk.classList.add('is-flat'); if (y !== null && walk.getBoundingClientRect().top < 0) root.scrollBy({ top: cur.getBoundingClientRect().top - y, behavior: 'instant' });
    $$('.dc-if .dc-if-t').forEach(plain); now.textContent = ''; poster.setAttribute('srcset', first.srcset); poster.setAttribute('src', first.src); poster.alt = first.alt;
    if (root.console && e) console.info('3D view: ' + e.message);
  }
  function thrifty() { var c = root.navigator.connection || {}; return !!c.saveData || /2g/.test(c.effectiveType || ''); }
  function webgl() { try { var c = doc.createElement('canvas'), g = c.getContext('webgl', { failIfMajorPerformanceCaveat: true }), ok = !!(g && g.getExtension('ANGLE_instanced_arrays') && g.getExtension('OES_standard_derivatives')), x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return ok; } catch (e) { return false; } }
  var near = null;
  function ready() {   // wide: the model loads by itself when the reader comes near. Small, or data saver: a button
    if (begun || walk.classList.contains('is-flat')) return; if (!wide.matches || thrifty()) { load.hidden = false; if (near) { near.disconnect(); near = null; } return; }
    load.hidden = true; if (near || !('IntersectionObserver' in root)) return;
    near = new IntersectionObserver(function (en) { if (en[en.length - 1].isIntersecting) { near.disconnect(); near = null; start(); } }, { rootMargin: '1200px 0px' }); near.observe(walk);
  }
  load.addEventListener('click', function () { start(); });
  function begin() { if (webgl()) ready(); else failed(null); }
  if (doc.prerendering) doc.addEventListener('prerenderingchange', begin, { once: true }); else begin();   // prepared in the background by the browser: only when it is really shown
  (wide.addEventListener ? wide.addEventListener.bind(wide, 'change') : wide.addListener.bind(wide))(function () { ready(); close(); if (live) { $$('.dc-if .dc-if-t').forEach(wide.matches ? button : plain); if (wide.matches) shown.view = ''; } if (cur) take(cur, true); });

  // small windows: the keys under the live model turn it to the field, in place. In all other cases they are plain links to the chapters
  function label() { now.textContent = ''; }   // the whole building: its layers carry their own names
  function none() { $$('.dc-bar .dc-keys a', stage).forEach(function (n) { n.removeAttribute('aria-current'); }); }
  function whole() { unpick(); none(); stage.classList.remove('is-case'); shown = { view: 'stack', key: '' }; F.go('stack'); lit(''); paint(); label(); says(null); }
  $('.dc-bar .dc-keys', stage).addEventListener('click', function (e) {
    var a = e.target.closest('a'); if (!a || wide.matches || !live) return; e.preventDefault();
    var ch = doc.getElementById(a.getAttribute('href').slice(1)), b = ch && $('[data-view]', ch); if (!b) return; unpick();
    $$('.dc-bar .dc-keys a', stage).forEach(function (n) { if (n === a) n.setAttribute('aria-current', 'true'); else n.removeAttribute('aria-current'); }); stage.classList.remove('is-case');
    shown = { view: b.getAttribute('data-view'), key: '' }; F.go(shown.view); lit(''); paint(); says(b); now.innerHTML = ''; var i = doc.createElement('b'); i.textContent = ch.getAttribute('data-letter'); now.appendChild(i); now.appendChild(doc.createTextNode(ch.getAttribute('data-name')));
  });
  // the cases: with a live model beside them their titles become buttons
  function plain(t) { if (t.firstElementChild) t.textContent = t.textContent; }
  function button(t) {
    if (t.firstElementChild) return; var b = doc.createElement('button'); b.type = 'button'; b.textContent = t.textContent; b.setAttribute('aria-pressed', 'false'); t.textContent = ''; t.appendChild(b);
    b.addEventListener('click', function () { if (live && wide.matches) take(t.closest('.dc-if'), true); });
  }

  /* ---------- controls ---------- */
  function touched() { hint.hidden = true; }
  host.addEventListener('pointerdown', function () { data(); touched(); });
  stage.addEventListener('click', function (e) {
    var b = e.target.closest('[data-dc]'); if (!b) return; var w = b.getAttribute('data-dc');
    if (w === 'close') { close(); return; } if (!live) return; touched();
    if (w === 'in') F.zoom(1.25); else if (w === 'out') F.zoom(.8);
    else if (w === 'reset') { if (wide.matches) F.go(shown.view); else whole(); }
    else if (w === 'pause') { var on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); F.pause(on); }
  });
  host.addEventListener('keydown', function (e) {
    if (!live || e.altKey || e.ctrlKey || e.metaKey) return; var k = e.key, d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[k];
    if (d) F.orbit(d[0], d[1]); else if (k === '+' || k === '=') F.zoom(1.25); else if (k === '-' || k === '_') F.zoom(.8); else if (k === '0' || k === 'Home') F.go(shown.view);
    else if (k === 'Enter') { data(); host.dispatchEvent(new CustomEvent('tap', { detail: { x: host.clientWidth / 2, y: host.clientHeight / 2, touch: true } })); } else return;
    e.preventDefault(); touched();
  });
  stage.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !card.hidden) { close(); host.focus(); } });

  /* ---------- a click on a part: what is it? ---------- */
  var PIPE = { CHWS: 'Chilled water, supply', CHWR: 'Chilled water, return', LCS: 'Coolant of hall 4, supply', LCR: 'Coolant of hall 4, return', DCW: 'Water', DR: 'Drain', STM: 'Storm water', FO: 'Fuel', FW: 'Fire water', PA: 'Sprinkler pipe', MUA: 'Fresh air duct', SA: 'Supply air duct', EA: 'Extract air duct', SMK: 'Smoke duct', PWA: 'Power, side A', PWB: 'Power, side B', TEL: 'Fibre and controls' };
  var FABRIC = { fence: ['Security fence', '3 m high, 817 m long, one truck gate'], road: ['Road paving', '200 mm, assumed'], yard: ['Concrete yard', '200 mm, assumed'], slab: ['Ground slab', '250 mm, assumed'], ext: ['Outside wall', 'Insulated panel, 300 mm'], w120: ['Blockwork wall', 'Planned with a 120-minute fire rating'], w60: ['Partition wall', 'Planned with a 60-minute fire rating'], w0: ['Partition wall', 'No fire rating'], col: ['Concrete column', '500 × 500 mm, assumed size'], foot: ['Pad footing', '1.8 × 1.8 × 0.6 m, assumed size'], raft: ['Steel beam', 'Main beam or tie, assumed size'], sec: ['Secondary steel beam', 'UB 305 × 165 × 40, assumed size'], roof: ['Roof', '300 mm, flat, assumed'], plinth: ['Plinth', 'Raises equipment 0.1 to 0.5 m'], room2: ['Room', ''] };
  var book = null, asked = false, wanted = null;
  function data() { if (asked) return; asked = true; fetch('../data/dc10-parts.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { var h = wanted; book = j; wanted = null; if (h && live) open(h); }).catch(function () { asked = false; wanted = null; }); }
  function months(n) { return n ? n === 1 ? 'every month' : n === 12 ? 'every year' : n === 24 ? 'every 2 years' : 'every ' + n + ' months' : ''; }
  function upper(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  // the routes are named as in the model; here they get the words of the page
  function route(s) {
    return upper(s.replace(/\s*\([^)]*\)/g, '').replace(/, manhole at.*$/, '').replace(/^(Connection|Sprinkler pipe|Duct), /, '').replace(/^CHW[SR] /, '').replace('loop pod 2', 'south loop').replace('loop pod 3', 'north loop').replace('attenuation tank', 'storm water tank')
      .replace('Carrier duct', 'Fibre duct').replace('CRAHs, CDUs', 'air units, coolant units').replace(/make-up air/i, 'fresh air').replace(/make-up/gi, 'refill').replace('Pre-action main', 'Sprinkler main,'));
  }
  function describe(h) {
    var p = h.part, t, i, r;
    if (h.what === 'item') { t = book.types[p.type]; if (!t) return null; i = t[6][p.n]; r = i !== undefined && book.zones[i]; return [t[4] + t[5][p.n], t[0], [['Rating', t[1]], [/^(2N|N\+|100|A and B|Duty|None|Own battery|Two s|Halls|Ring)/.test(t[2]) ? 'Backup' : 'Note', t[2] === 'None' ? 'No backup' : t[2] === 'Ring fed both ways' ? 'One ring, water can run in both directions' : t[2]], ['Service', months(t[3])], ['Place', r || '']]]; }
    if (h.what === 'run') { t = p.type && book.types[p.type]; return ['', PIPE[p.sys] || 'Pipe', [[t ? 'Connects to' : 'Route', t ? t[0] : route(p.run || '')]]]; }
    if (h.what === 'door') { r = book.doors[h.n]; if (!r) return null; t = (/^([^,]+), (.+?)(?:, \d+ min.*)?$/.exec(r[1]) || ['', r[1], '']).slice(1); i = /(\d+) min/.exec(r[1]); return [r[0], t[0], [['Connects', t[1].replace(/^(.+) to (outside)$/, '$1 to the outside').replace(/^outside to (.+)$/, 'Outside to $1')], ['Fire', i ? 'Planned for ' + i[1] + ' minutes' : 'No fire rating']]]; }
    if (h.what === 'room') { r = book.rooms[h.n]; return r && [r[1], r[0], [['Area', String(r[2]).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' m²']]]; }
    r = FABRIC[h.layer]; return r && ['', r[0], [['Design', r[1]]]];
  }
  host.addEventListener('tap', function (e) {
    var h = F && F.pick(e.detail.x, e.detail.y, e.detail.touch ? 10 : 4); wanted = null; if (!h) { close(); return; }
    if (book) open(h); else { wanted = h; data(); }   // the first click waits for the list of parts
  });
  function open(h) {
    var d = describe(h); if (!d) { close(); return; } var p = h.part;
    $('.dc-card-no', card).textContent = d[0]; $('.dc-card-t', card).textContent = d[1]; var dl = $('dl', card); dl.innerHTML = '';
    d[2].forEach(function (r) { if (!r[1]) return; var v = doc.createElement('div'), a = doc.createElement('dt'), b = doc.createElement('dd'); a.textContent = r[0]; b.textContent = r[1]; v.appendChild(a); v.appendChild(b); dl.appendChild(v); });
    card.hidden = false; chosen = !p ? null : h.what === 'item' ? function (q) { return q === p; } : function (q) { return q.run !== undefined && q.sys === p.sys && q.run === p.run && (p.run ? true : q === p); }; paint();
  }
  function unpick() { var had = card.contains(doc.activeElement); chosen = wanted = null; card.hidden = true; if (had) host.focus({ preventScroll: true }); }
  function close() { if (card.hidden) return; unpick(); if (live) paint(); }
})(window);
