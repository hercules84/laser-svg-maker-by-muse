// A laser's USB serial port over WebUSB, for phones and tablets (Chrome on Android, and the Android app).
// It looks like a Web Serial port (open, readable, writable, close), so the same GRBL code drives both.
// Chips: CDC-ACM (ESP32-S3 and most new boards, CH9102), CH340/CH341, CP210x and FTDI.

export const USB_FILTERS = [
  { classCode: 0x02 }, { classCode: 0x0a },     // CDC serial (ESP32-S3 native USB, CH9102, Arduino)
  { vendorId: 0x1a86 },                         // WCH CH340 / CH341 / CH9102
  { vendorId: 0x10c4 },                         // Silicon Labs CP210x
  { vendorId: 0x0403 },                         // FTDI
  { vendorId: 0x303a },                         // Espressif
];

const CH34X = new Set([0x7523, 0x5523, 0x7522, 0x5512]);
const eps = alt => ({
  in: alt.endpoints.find(e => e.direction === 'in' && e.type === 'bulk'),
  out: alt.endpoints.find(e => e.direction === 'out' && e.type === 'bulk'),
});

export class UsbSerialPort {
  constructor(device) { this.device = device; this.readable = null; this.writable = null; }
  getInfo() { return { usbVendorId: this.device.vendorId, usbProductId: this.device.productId }; }

  async open({ baudRate = 115200 } = {}) {
    const d = this.device;
    await d.open();
    if (!d.configuration) await d.selectConfiguration(1);
    const ifs = d.configuration.interfaces;
    const vendorOut = (request, value, index = 0, data) =>
      d.controlTransferOut({ requestType: 'vendor', recipient: 'device', request, value, index }, data);
    let kind, dataIf, ep;
    if (d.vendorId === 0x1a86 && CH34X.has(d.productId)) kind = 'ch34x';
    else if (d.vendorId === 0x10c4) kind = 'cp210x';
    else if (d.vendorId === 0x0403) kind = 'ftdi';
    else kind = 'cdc';

    if (kind === 'cdc') {
      dataIf = ifs.find(i => i.alternates.some(a => a.interfaceClass === 0x0a && eps(a).in && eps(a).out));
      const ctrlIf = ifs.find(i => i.alternates[0].interfaceClass === 0x02);
      if (!dataIf) throw new Error('This USB device has no serial port.');
      if (ctrlIf) { try { await d.claimInterface(ctrlIf.interfaceNumber); } catch { } }
      await d.claimInterface(dataIf.interfaceNumber);
      const alt = dataIf.alternates.find(a => a.interfaceClass === 0x0a && eps(a).in) || dataIf.alternates[0];
      if (alt.alternateSetting) await d.selectAlternateInterface(dataIf.interfaceNumber, alt.alternateSetting);
      ep = eps(alt);
      if (ctrlIf) {
        const ctl = (request, value, data) => d.controlTransferOut({ requestType: 'class', recipient: 'interface', request, value, index: ctrlIf.interfaceNumber }, data);
        const lc = new DataView(new ArrayBuffer(7)); lc.setUint32(0, baudRate, true); lc.setUint8(4, 0); lc.setUint8(5, 0); lc.setUint8(6, 8);
        try { await ctl(0x20, 0, lc.buffer); } catch { }   // SET_LINE_CODING 8N1
        try { await ctl(0x22, 0x03, undefined); } catch { } // DTR and RTS on, as Web Serial does
      }
    } else {
      dataIf = ifs[0];
      await d.claimInterface(dataIf.interfaceNumber);
      ep = eps(dataIf.alternates[0]);
      if (kind === 'ch34x') {
        const baud = async () => {
          let factor = Math.floor(1532620800 / baudRate), div = 3;
          while (factor > 0xfff0 && div > 0) { factor >>= 3; div--; }
          factor = 0x10000 - factor; div |= 0x80;
          await vendorOut(0x9a, 0x1312, (factor & 0xff00) | div);
          await vendorOut(0x9a, 0x0f2c, factor & 0xff);
        };
        try { await d.controlTransferIn({ requestType: 'vendor', recipient: 'device', request: 0x5f, value: 0, index: 0 }, 2); } catch { }
        await vendorOut(0xa1, 0, 0);
        await baud();
        await vendorOut(0x9a, 0x2518, 0xc3);              // 8N1, receive and send on
        await vendorOut(0xa1, 0x501f, 0xd90a);
        await baud();
        await vendorOut(0xa4, ~((1 << 5) | (1 << 6)) & 0xffff, 0); // DTR and RTS on
      } else if (kind === 'cp210x') {
        const n = dataIf.interfaceNumber;
        const cp = (request, value, data) => d.controlTransferOut({ requestType: 'vendor', recipient: 'interface', request, value, index: n }, data);
        const b = new DataView(new ArrayBuffer(4)); b.setUint32(0, baudRate, true);
        await cp(0x00, 0x0001);          // enable
        await cp(0x1e, 0, b.buffer);     // baud
        await cp(0x03, 0x0800);          // 8N1
        await cp(0x07, 0x0303);          // DTR and RTS on
      } else {
        const port = dataIf.interfaceNumber + 1;
        await vendorOut(0x00, 0, port);                                   // reset
        await vendorOut(0x03, Math.round(3000000 / baudRate) & 0xffff, port); // baud
        await vendorOut(0x04, 0x0008, port);                              // 8N1
        await vendorOut(0x01, 0x0303, port);                              // DTR and RTS on
      }
    }
    if (!ep?.in || !ep?.out) throw new Error('This USB device has no serial port.');

    const size = ep.in.packetSize || 64, ftdi = kind === 'ftdi';
    this.readable = new ReadableStream({
      pull: async ctrl => {
        try {
          const r = await d.transferIn(ep.in.endpointNumber, ftdi ? size : 4096);
          if (r.status === 'stall') { await d.clearHalt('in', ep.in.endpointNumber); return; }
          let bytes = new Uint8Array(r.data?.buffer || new ArrayBuffer(0), r.data?.byteOffset || 0, r.data?.byteLength || 0);
          if (ftdi) { // every packet starts with 2 status bytes
            const parts = [];
            for (let i = 0; i < bytes.length; i += size) parts.push(bytes.subarray(i + 2, Math.min(i + size, bytes.length)));
            const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0;
            for (const p of parts) { all.set(p, o); o += p.length; }
            bytes = all;
            if (!bytes.length) await new Promise(res => setTimeout(res, 10));
          }
          if (bytes.length) ctrl.enqueue(bytes.slice());
        } catch (e) { ctrl.error(e); }
      },
    });
    this.writable = new WritableStream({
      write: async chunk => {
        for (let i = 0; i < chunk.length; i += 512) await d.transferOut(ep.out.endpointNumber, chunk.subarray(i, i + 512));
      },
    });
  }

  async close() {
    try { await this.device.close(); } catch { }
    this.readable = null; this.writable = null;
  }
}

// Ask the person to pick the laser in Android's USB list. Resolves to a port, or throws NotFoundError.
export async function requestUsbSerialPort() {
  const dev = await navigator.usb.requestDevice({ filters: USB_FILTERS });
  return new UsbSerialPort(dev);
}

// Phones and tablets with no Web Serial for USB: use WebUSB there.
export const useWebUsb = () => !!globalThis.navigator?.usb &&
  (/Android/i.test(navigator.userAgent || '') || !('serial' in navigator));
