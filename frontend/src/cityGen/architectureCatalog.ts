import type { Architecture } from './architecture';

function family(group: string) {
  return (name: string, width: number, depth: number, draw: Architecture['draw']): Architecture =>
    ({ family: group, name, width, depth, draw });
}

const mega = family('Megastructures');
const homes = family('High-density housing');
const mixed = family('Mixed use');
const corner = family('Corner lots');
const utility = family('Infrastructure');
const venue = family('Entertainment');
const compact = family('Low-cost housing');
const publicUse = family('Institutions');

export const architectureCatalog: Architecture[] = [
  mega('Union Spire', 72, 52, p => {
    p(0, 0, 20, 20, 0, 12);
    p(6, 3, 14, 15, 12, 153);
    p(8, 5, 12, 13, 153, 170);
    for (const x of [1, 14]) {
      p(x, 6, x + 5, 18, 12, 90);
      p(x + 1, 7, x + 4, 16, 90, 116);
    }
    for (const y of [42, 84]) p(.5, 5, 19.5, 19, y, y + 4);
    p(9.7, 8, 10.3, 10, 170, 190);
  }),
  mega('Twin Rivers', 80, 44, p => {
    p(0, 0, 20, 20, 0, 9);
    for (const x of [1, 13]) {
      p(x, 2, x + 6, 18, 9, 122);
      p(x + 1, 3, x + 5, 17, 122, 135);
      p(x + 2, 1, x + 4, 19, 9, 130);
    }
    for (const y of [46, 98]) {
      p(7, 6, 13, 14, y, y + 9);
      p(7, 5, 13, 15, y, y + 1);
    }
  }),
  mega('Cascade Exchange', 76, 56, p => {
    p(0, 0, 20, 20, 0, 10);
    for (let i = 0; i < 5; i++) {
      p(1 + i * 3, 1 + i, 19, 18 - i, 10 + i * 24, 32 + i * 24);
      p(.6 + i * 3, .6 + i, 19.4, 18.4 - i, 32 + i * 24, 34 + i * 24);
    }
    p(15, 6, 18, 11, 130, 145);
  }),
  mega('Vector Works', 68, 64, p => {
    p(0, 0, 20, 20, 0, 11);
    p(4, 4, 16, 16, 11, 154, 'cylinder');
    for (const x of [1, 13]) for (const z of [1, 13]) {
      p(x, z, x + 6, z + 6, 11, z === 1 ? 118 : 74);
    }
    for (const y of [65, 108, 146]) p(2, 2, 18, 18, y, y + 7, 'cylinder');
  }),
  mega('Skyline Freight', 84, 46, p => {
    p(0, 0, 20, 20, 0, 14);
    for (const x of [2, 14]) p(x, 4, x + 4, 16, 14, 130);
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * 2;
      p(x, 2, x + 18, 18, 22 + i * 26, 41 + i * 26);
    }
    p(2, 3, 6, 17, 130, 137);
  }),
  mega('Capitol Reach', 80, 60, p => {
    p(0, 0, 20, 20, 0, 8);
    p(3, 2, 17, 10, 8, 116);
    for (let i = 0; i < 3; i++) {
      p(1 + i, 10, 19 - i, 19 - i * 3, 8 + 26 * i, 34 + 26 * i);
    }
    p(2, 1, 18, 11, 116, 123);
    p(5, 3, 15, 9, 123, 131);
    for (const x of [4, 15]) p(x, 2, x + 1, 4, 123, 148);
  }),

  homes('Cedar Terrace', 42, 24, p => {
    p(0, 1, 20, 18, 0, 6);
    p(1, 2, 19, 15, 6, 54);
    for (let y = 9; y < 54; y += 6) p(1, 15, 19, 19, y, y + .8);
    p(8, 15, 12, 20, 0, 57);
  }),
  homes('Garden Court', 46, 42, p => {
    p(0, 0, 20, 5, 0, 40);
    for (const x of [0, 15]) {
      p(x, 5, x + 5, 20, 0, 32);
      p(x, 16, x + 5, 20, 32, 36);
    }
    p(4.75, 16, 15.25, 19, 18, 21);
  }),
  homes('Railhouse', 32, 28, p => {
    p(0, 0, 20, 20, 0, 4);
    for (let i = 0; i < 6; i++) {
      const z = i % 2 ? 0 : 4;
      p(1, z, 19, z + 16, 4 + i * 8, 12 + i * 8);
    }
    p(7, 3, 13, 14, 52, 55);
  }),
  homes('Lakeview', 30, 30, p => {
    p(0, 0, 20, 20, 0, 5);
    p(2, 2, 18, 18, 5, 65, 'cylinder', 10);
    for (let y = 13; y <= 65; y += 13) p(1, 1, 19, 19, y, y + 1, 'cylinder', 10);
    p(5, 5, 15, 15, 66, 69, 'cylinder', 10);
  }),
  homes('Juniper Flats', 40, 24, p => {
    p(0, 0, 20, 19, 0, 5);
    for (let i = 0; i < 4; i++) {
      const z = i % 2 ? 0 : 4, h = [28, 43, 50, 36][i];
      p(5 * i, z, 5 * i + 5, z + 15, 5, h);
      p(5 * i + 1, z + 3, 5 * i + 4, z + 10, h, h + 2);
    }
  }),
  homes('Eastbank', 38, 32, p => {
    p(0, 0, 20, 20, 0, 4);
    p(1, 1, 19, 7, 4, 56);
    p(1, 12, 19, 19, 4, 32);
    p(8, 7, 12, 12, 4, 39);
    for (const y of [12, 22, 32]) p(.5, 11, 19.5, 20, y, y + 1);
  }),

  mixed('Market Row', 38, 28, p => {
    p(0, 0, 20, 16, 0, 9);
    for (let x = 0; x < 20; x += 4) p(x + .2, 16, x + 3.8, 19, 0, 6);
    p(0, 16, 20, 20, 6, 7);
    p(1, 1, 19, 12, 9, 34);
    p(2, 2, 9, 10, 34, 39);
  }),
  mixed('Congress Plaza', 46, 36, p => {
    p(0, 0, 20, 20, 0, 12);
    p(2, 1, 11, 13, 12, 76);
    p(11, 1, 18, 11, 12, 42);
    for (const y of [5, 12]) p(0, 14, 20, 20, y, y + 1);
    p(3, 2, 10, 12, 76, 82);
    p(12, 13, 18, 19, 13, 20, 'cylinder');
  }),
  mixed('South Arcade', 40, 25, p => {
    p(0, 0, 20, 13, 0, 28);
    for (let x = 1; x < 20; x += 3) p(x, 17, x + .8, 19, 0, 6);
    p(0, 13, 20, 20, 6, 9);
    p(1, 13, 19, 18, 9, 23);
    p(7, 1, 13, 9, 28, 32);
  }),
  mixed('Hotel Delta', 36, 32, p => {
    p(0, 0, 20, 17, 0, 10);
    p(5, 16.75, 15, 20, 4, 5);
    p(1, 1, 17, 14, 10, 16);
    p(3, 1, 15, 13, 16, 62, 'cylinder', 6);
    p(2, 0, 16, 14, 62, 66, 'cylinder', 6);
    p(14, 8, 19, 16, 10, 36);
  }),
  mixed('The Foundry Lofts', 44, 32, p => {
    p(0, 0, 20, 19, 0, 8);
    for (let x = 0; x < 20; x += 5) {
      p(x, 10, x + 5, 19, 8, 13, 'pyramid', 4);
      p(x + 1, 17, x + 4, 20, 0, 5);
    }
    p(1, 1, 19, 10, 8, 27);
    p(2, 1, 4, 4, 27, 38, 'cylinder');
  }),
  mixed('Broadway Steps', 32, 32, p => {
    p(0, 0, 20, 18, 0, 7);
    p(1, 16, 19, 20, 4, 5);
    for (let i = 0; i < 4; i++) {
      p(1, 1, 19, 17 - i * 3, 7 + i * 9, 16 + i * 9);
      p(1, 17 - i * 3, 19, 18 - i * 3, 7 + i * 9, 8 + i * 9);
    }
  }),

  corner('Flatiron', 32, 38, p => {
    p(0, 0, 20, 20, 0, 6, 'cylinder', 3);
    p(.5, .5, 19.5, 19.5, 6, 43, 'cylinder', 3);
    p(0, 0, 20, 20, 43, 45, 'cylinder', 3);
    p(6, 6, 14, 14, 45, 49, 'cylinder', 3);
  }),
  corner('Sixth & Rio', 30, 28, p => {
    p(0, 0, 7, 20, 0, 23);
    p(7, 13, 20, 20, 0, 18);
    p(0, 13, 7, 20, 23, 33);
    p(1, 14, 6, 19, 33, 36);
  }),
  corner('Switchback', 34, 32, p => {
    for (let i = 0; i < 5; i++) {
      const x = 4 * i;
      p(x, 0, x + 4, 20 - x, 0, 12 + i * 4);
    }
    p(12, 1, 16, 5, 24, 30);
  }),
  corner('Radius House', 34, 34, p => {
    p(0, 0, 20, 9, 0, 16);
    p(0, 9, 9, 20, 0, 16);
    p(6, 6, 20, 20, 0, 28, 'cylinder', 12);
    p(5, 5, 20, 20, 28, 30, 'cylinder', 12);
    p(9, 9, 17, 17, 30, 33, 'cylinder');
  }),
  corner('Needle Point', 26, 38, p => {
    p(0, 0, 20, 20, 0, 17, 'cylinder', 3);
    p(1, 1, 19, 17, 17, 56, 'cylinder', 3);
    p(4, 4, 16, 15, 56, 66, 'cylinder', 3);
    p(9.6, 9, 10.4, 10, 66, 78);
  }),
  corner('Junction Books', 26, 22, p => {
    p(0, 0, 20, 13, 0, 12);
    p(0, 13, 13, 20, 0, 12);
    p(13, 13, 17, 17, 0, 12);
    p(1, 1, 13, 16, 12, 18);
    p(1, 16, 11, 20, 5, 6);
  }),

  utility('Park Deck 07', 46, 34, p => {
    p(0, 0, 20, 20, 0, 1);
    for (const x of [1, 17]) for (const z of [1, 16]) p(x, z, x + 2, z + 3, 1, 20);
    for (let y = 5; y <= 20; y += 5) p(0, 0, 20, 20, y, y + 1);
    p(8, 0, 12, 6, 1, 24);
  }),
  utility('Central Terminal', 60, 38, p => {
    p(0, 0, 20, 20, 0, 2);
    p(0, 0, 20, 5, 2, 14);
    for (const x of [3, 10, 17]) {
      p(x - .5, 5, x + .5, 18, 2, 8);
      p(x - 3, 5, x + 3, 20, 8, 9);
      p(x - 2, 5, x + 2, 19, 9, 10);
    }
    p(8, 0, 12, 5, 14, 24);
  }),
  utility('Grid South', 48, 34, p => {
    p(0, 0, 20, 20, 0, 2);
    p(1, 1, 19, 10, 2, 14);
    for (const x of [2, 7, 12]) {
      p(x, 2, x + 2, 5, 14, 38, 'cylinder');
      p(x, 12, x + 4, 18, 2, 9, 'cylinder');
    }
  }),
  utility('Data Vault', 40, 34, p => {
    p(0, 0, 20, 20, 0, 4);
    p(2, 1, 18, 18, 4, 22);
    for (let i = 0; i < 5; i++) {
      p(2 + i * 3.4, 18, 3.8 + i * 3.4, 20, 4, 21);
      p(2 + i * 3.4, 3, 3.8 + i * 3.4, 14, 22, 24);
    }
  }),
  utility('Water Works', 38, 30, p => {
    p(0, 0, 20, 20, 0, 1);
    for (const x of [1, 11]) {
      p(x + 2, 5, x + 6, 10, 1, 13, 'cylinder');
      p(x, 2, x + 8, 13, 13, 21, 'cylinder');
      p(x, 2, x + 8, 13, 21, 24, 'pyramid');
    }
    p(3, 14, 17, 19, 1, 7);
  }),
  utility('Uplink Station', 32, 26, p => {
    p(0, 0, 20, 20, 0, 7);
    p(2, 2, 10, 12, 7, 14);
    p(4, 4, 8, 10, 14, 33);
    for (const y of [20, 26, 32]) p(2, 2, 10, 12, y, y + 1, 'cylinder');
    p(5.6, 6, 6.4, 7, 33, 47);
    p(12, 4, 19, 13, 7, 16, 'sphere');
  }),

  venue('Capitol Bowl', 74, 60, p => {
    p(0, 0, 20, 20, 0, 2);
    for (let i = 0; i < 3; i++) {
      const a = 4 - i * 1.5, y = 2 + i * 5;
      for (const z of [a, 18 - a]) p(a, z, 20 - a, z + 2, 2, y + 5);
      for (const x of [a, 18 - a]) p(x, a + 2, x + 2, 18 - a, 2, y + 5);
    }
    p(6, 1, 14, 3, 17, 21);
  }),
  venue('Neon Palace', 40, 32, p => {
    p(0, 0, 20, 16, 0, 11);
    p(2, 1, 18, 12, 11, 18);
    p(3, 16, 17, 19, 0, 6);
    p(2, 16, 18, 20, 6, 8);
    for (const x of [1, 16]) {
      p(x, 13, x + 3, 18, 0, 20);
      p(x + 1, 14, x + 2, 17, 20, 25);
    }
  }),
  venue('Club Circuit', 28, 28, p => {
    p(0, 0, 20, 20, 0, 5);
    p(1, 1, 19, 19, 5, 13, 'cylinder', 12);
    p(0, 0, 20, 20, 13, 15, 'cylinder', 12);
    p(4, 4, 16, 16, 15, 19, 'cylinder', 12);
    p(7, 13, 13, 20, 5, 10);
  }),
  venue('Lucky Seven', 46, 38, p => {
    p(0, 0, 20, 20, 0, 9);
    p(1, 1, 6, 14, 9, 44);
    p(6, 1, 19, 6, 9, 44);
    p(.5, .5, 19.5, 7, 44, 48);
    p(9, 8, 19, 19, 9, 17, 'cylinder');
    p(9, 8, 19, 19, 17, 27, 'pyramid');
    p(2, 3, 4, 5, 48, 55);
  }),
  venue('Dome Pavilion', 52, 48, p => {
    p(0, 0, 20, 20, 0, 3);
    p(1, 0, 19, 18, 3, 10, 'cylinder', 16);
    p(1, 0, 19, 18, 3, 26, 'sphere', 12);
    p(5, 16, 15, 20, 3, 8);
  }),
  venue('Soundstage', 46, 32, p => {
    p(0, 1, 20, 16, 0, 14);
    p(1, 16, 19, 20, 0, 6);
    for (const x of [1, 7, 13]) {
      p(x, 2, x + 5, 15, 14, 17);
      p(x + 1, 2, x + 4, 15, 17, 19);
    }
    p(16, 11, 19, 17, 14, 25);
  }),

  compact('Alley Row', 28, 16, p => {
    for (let i = 0; i < 5; i++) {
      const x = i * 4, h = [6, 8, 6, 11, 8][i];
      p(x, 1, x + 4, 16, 0, h);
      p(x, 15.75, x + 3.7, 19, 3, 3.5);
      if (i % 2) p(x, 2, x + 3, 8, h, h + 3);
    }
  }),
  compact('Boxyard', 22, 18, p => {
    p(0, 0, 20, 20, 0, 1);
    for (let i = 0; i < 3; i++) {
      const x = i % 2 ? 4 : 0;
      p(x, 1, x + 16, 8, 1 + i * 4, 5 + i * 4);
      p(4 - x, 9, 20 - x, 16, 1 + i * 4, 5 + i * 4);
    }
    p(0, 16, 6, 20, 1, 5);
  }),
  compact('Canal Walk', 24, 22, p => {
    p(0, 0, 20, 6, 0, 13);
    for (const x of [0, 13]) {
      p(x, 6, x + 7, 20, 0, 9);
      p(x, 7, x + 6, 14, 9, 12);
    }
    p(6.75, 9, 13.25, 12, 5, 6);
  }),
  compact('Service Flats', 24, 14, p => {
    p(0, 0, 20, 15, 0, 16);
    for (const y of [4, 8, 12, 16]) p(0, 15, 20, 19, y, y + .6);
    p(16, 15, 20, 20, 0, 19);
    p(2, 2, 7, 9, 16, 20);
    p(10, 3, 14, 10, 16, 19, 'cylinder');
  }),
  compact('Tin Court', 26, 20, p => {
    p(0, 0, 10, 11, 0, 7);
    p(10, 1, 20, 11, 0, 5);
    p(0, 11, 7, 20, 0, 4);
    p(12, 11, 19, 19, 0, 6);
    for (const [x, z, y] of [[0, 0, 7], [10, 1, 5], [0, 10, 4], [10, 10, 6]]) {
      p(x, z, x + 10, z + 9, y, y + .6);
    }
  }),
  compact('East Viaduct', 28, 18, p => {
    p(0, 0, 20, 20, 0, 1);
    for (const x of [1, 9, 17]) p(x, 2, x + 2, 17, 1, 6);
    p(0, 0, 20, 19, 6, 8);
    p(0, 2, 12, 16, 8, 15);
    p(12, 1, 20, 17, 8, 12);
    p(2, 3, 8, 12, 15, 18);
  }),

  publicUse('Mercy Medical', 58, 48, p => {
    p(0, 0, 20, 18, 0, 8);
    p(1, 4, 19, 10, 8, 34);
    p(7, 0, 13, 4, 8, 34);
    p(7, 10, 13, 17, 8, 34);
    p(5, 2, 15, 13, 34, 36, 'cylinder', 12);
    p(8, 5, 12, 10, 36, 36.5);
    p(6, 16, 14, 20, 5, 6);
  }),
  publicUse('Union Library', 42, 34, p => {
    p(0, 0, 20, 20, 0, 2);
    p(1, 1, 19, 14, 2, 16);
    for (let x = 1; x < 20; x += 3) p(x, 16, x + .8, 18, 2, 14);
    p(0, 14, 20, 19, 14, 16);
    p(3, 3, 17, 15, 16, 18);
    p(6, 5, 14, 12, 18, 21);
  }),
  publicUse('West Campus', 62, 48, p => {
    p(0, 0, 20, 5, 0, 17);
    for (const x of [0, 16]) p(x, 5, x + 4, 20, 0, 13);
    p(7, 1, 13, 7, 0, 34);
    p(6.5, .5, 13.5, 7.5, 34, 36);
    p(7, 1, 13, 7, 36, 44, 'pyramid', 4);
    p(3.75, 16, 16.25, 18, 7, 10);
  }),
  publicUse('Bio Research', 48, 36, p => {
    p(0, 0, 20, 20, 0, 3);
    for (const x of [1, 7, 13]) {
      p(x, 1, x + 5, 16, 3, 21);
      p(x + 1, 2, x + 4, 8, 21, 24);
    }
    p(1, 16, 18, 19, 3, 12);
    p(8, 10, 11, 14, 21, 26, 'sphere');
  }),
  publicUse('County Hall', 50, 36, p => {
    p(0, 0, 20, 18, 0, 7);
    p(1, 2, 19, 16, 7, 14);
    p(6, 4, 14, 14, 14, 22, 'cylinder', 12);
    p(6, 4, 14, 14, 17, 33, 'sphere', 12);
    p(4, 16, 16, 20, 0, 2);
    p(5, 16, 15, 19, 2, 4);
    p(6, 16, 14, 18, 4, 6);
  }),
  publicUse('District 12', 44, 34, p => {
    p(0, 0, 20, 18, 0, 8);
    p(0, 0, 9, 14, 8, 29);
    p(10, 0, 20, 11, 8, 19);
    p(1, 1, 8, 12, 29, 32);
    p(2, 3, 4, 6, 32, 44);
    for (const x of [10, 13, 16]) p(x, 18, x + 2.6, 20, 0, 6);
  }),
];
