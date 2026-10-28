// Process-only fault injection: shorten Date(now + 24h), without a production
// test switch or a modified engine. Date.now and normal store timestamps stay real.
const NativeDate = Date;
globalThis.Date = class extends NativeDate {
  constructor(...args) {
    if (args.length === 1 && typeof args[0] === 'number' && args[0] > NativeDate.now() + 23 * 3600000) args[0] = NativeDate.now() + 3000;
    super(...args);
  }
};
