export function zonedDateTimeToIso(value: string, timeZone: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Enter a valid scheduled date and time.");

  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const desired = {
    year: Number(yearText),
    month: Number(monthText),
    day: Number(dayText),
    hour: Number(hourText),
    minute: Number(minuteText),
  };
  const targetUtc = Date.UTC(desired.year, desired.month - 1, desired.day, desired.hour, desired.minute);
  const dateCheck = new Date(targetUtc);
  if (
    dateCheck.getUTCFullYear() !== desired.year
    || dateCheck.getUTCMonth() + 1 !== desired.month
    || dateCheck.getUTCDate() !== desired.day
    || desired.hour > 23
    || desired.minute > 59
  ) {
    throw new Error("Enter a valid scheduled date and time.");
  }

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  let guess = targetUtc;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(guess)).map((part) => [part.type, Number(part.value)]),
    );
    const representedUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
    const difference = targetUtc - representedUtc;
    if (difference === 0) return new Date(guess).toISOString();
    guess += difference;
  }
  throw new Error("That local time does not exist in the selected time zone.");
}
