/**
 * Savour the Local: saves website responses into this Google Sheet.
 * Paste into Extensions > Apps Script of your Google Sheet. Run setup() once, then Deploy as a web app.
 */
const PHOTO_FOLDER_ID = ""; // ID of a private Google Drive folder for food photos (the part after /folders/ in its URL)

const SPANE = [
  "Positive",
  "Negative",
  "Good",
  "Bad",
  "Pleasant",
  "Unpleasant",
  "Happy",
  "Sad",
  "Afraid",
  "Joyful",
  "Angry",
  "Contented",
];
const POS = [0, 2, 4, 6, 9, 11],
  NEG = [1, 3, 5, 7, 8, 10];

/** Run once: creates the three tabs with headers. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  makeSheet(ss, "Codes", ["Code", "Recruited by (group member)"]);
  makeSheet(
    ss,
    "Surveys",
    ["Submitted at", "Code", "Recruited by", "Day"].concat(SPANE, [
      "SPANE-P",
      "SPANE-N",
      "SPANE-B",
      "What changed (Day 8)",
      "Favourite day (Day 8)",
    ]),
  );
  makeSheet(ss, "Daily", [
    "Submitted at",
    "Code",
    "Recruited by",
    "Day",
    "Did activity",
    "Food or drink",
    "Why they chose it",
    "Mood before (1-10)",
    "Mood after (1-10)",
    "Mood change",
    "What they noticed",
    "How it made them feel",
    "Photo",
  ]);
  setupResults(ss);
}

/** Builds the People and Results tabs. Run setup() again any time to rebuild them. */
function setupResults(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  const PRE = '"Day 0 (before)"',
    POST = '"Final (after Day 7)"';

  // People tab: one row per participant, before and after scores side by side
  let pp = ss.getSheetByName("People") || ss.insertSheet("People");
  pp.clear();
  pp.getRange(1, 1, 1, 8)
    .setValues([
      [
        "Code",
        "Before: positive",
        "Before: negative",
        "Before: balance",
        "After: positive",
        "After: negative",
        "After: balance",
        "Balance change",
      ],
    ])
    .setFontWeight("bold");
  pp.setFrozenRows(1);
  pp.getRange("A2").setFormula('=IFERROR(SORT(UNIQUE(FILTER(Surveys!B2:B,Surveys!B2:B<>""))),)');
  const cols = [
    ["B", "Q", PRE],
    ["C", "R", PRE],
    ["D", "S", PRE],
    ["E", "Q", POST],
    ["F", "R", POST],
    ["G", "S", POST],
  ];
  cols.forEach(function (c) {
    pp.getRange(c[0] + "2").setFormula(
      '=ARRAYFORMULA(IF(A2:A="","",IF(COUNTIFS(Surveys!B2:B,A2:A,Surveys!D2:D,' +
        c[2] +
        ')=0,"",SUMIFS(Surveys!' +
        c[1] +
        "2:" +
        c[1] +
        ",Surveys!B2:B,A2:A,Surveys!D2:D," +
        c[2] +
        "))))",
    );
  });
  pp.getRange("H2").setFormula(
    '=ARRAYFORMULA(IF(A2:A="","",IF((D2:D="")+(G2:G=""),"",G2:G-D2:D)))',
  );

  // Results tab: the numbers for your presentation
  let rs = ss.getSheetByName("Results") || ss.insertSheet("Results");
  rs.clear();
  rs.getRange("A1")
    .setValue("Sip & Savour results (these update automatically)")
    .setFontWeight("bold")
    .setFontSize(14);
  rs.getRange("A2").setValue(
    "Only participants who finished both Day 0 and the final check-in are counted in the before/after table.",
  );
  rs.getRange("A4:B5").setValues([
    ["Participants with both check-ins", "=COUNT(People!H2:H)"],
    ["% whose balance went up", '=IFERROR(COUNTIF(People!H2:H,">0")/B4,"")'],
  ]);
  rs.getRange("B5").setNumberFormat("0%");
  rs.getRange("A7:G7")
    .setValues([
      ["Measure", "Before: mean", "Before: SD", "After: mean", "After: SD", "Change", "% change"],
    ])
    .setFontWeight("bold");
  const rows = [
    ["Positive feelings (SPANE-P)", "B", "E"],
    ["Negative feelings (SPANE-N)", "C", "F"],
    ["Affect balance (SPANE-B)", "D", "G"],
  ];
  rows.forEach(function (r, k) {
    const row = 8 + k,
      keep = 'People!H2:H<>""';
    rs.getRange(row, 1, 1, 7).setFormulas([
      [
        '="' + r[0] + '"',
        "=IFERROR(AVERAGE(FILTER(People!" + r[1] + "2:" + r[1] + "," + keep + ')),"")',
        "=IFERROR(STDEV(FILTER(People!" + r[1] + "2:" + r[1] + "," + keep + ')),"")',
        "=IFERROR(AVERAGE(FILTER(People!" + r[2] + "2:" + r[2] + "," + keep + ')),"")',
        "=IFERROR(STDEV(FILTER(People!" + r[2] + "2:" + r[2] + "," + keep + ')),"")',
        "=IFERROR(D" + row + "-B" + row + ',"")',
        "=IFERROR((D" + row + "-B" + row + ")/ABS(B" + row + '),"")',
      ],
    ]);
  });
  rs.getRange("B8:F10").setNumberFormat("0.00");
  rs.getRange("G8:G10").setNumberFormat("0.0%");

  rs.getRange("A13:H13")
    .setValues([
      [
        "Day",
        "Theme",
        "Check-ins",
        "% did it fully",
        "Avg mood before",
        "Avg mood after",
        "Avg change",
        "Technique",
      ],
    ])
    .setFontWeight("bold");
  const days = [
    ["A lunch favourite", "Slow down, phone away"],
    ["A sweet treat you like", "Eyes closed for the first bite"],
    ["A childhood snack", "Recall the memory"],
    ["Something to share", "Eat it with someone"],
    ["A drink you love", "Mental photo in 6 words"],
    ["A healthy meal you enjoy", "Appreciate the story behind it"],
    ["A favourite you can easily get", "Imagine the first bite"],
  ];
  days.forEach(function (d, k) {
    const row = 14 + k,
      day = k + 1;
    rs.getRange(row, 1, 1, 8).setFormulas([
      [
        "=" + day,
        '="' + d[0] + '"',
        "=COUNTIF(Daily!D2:D," + day + ")",
        "=IFERROR(COUNTIFS(Daily!D2:D," + day + ',Daily!E2:E,"Fully")/C' + row + ',"")',
        "=IFERROR(AVERAGEIFS(Daily!H2:H,Daily!D2:D," + day + ',Daily!E2:E,"<>Skipped"),"")',
        "=IFERROR(AVERAGEIFS(Daily!I2:I,Daily!D2:D," + day + ',Daily!E2:E,"<>Skipped"),"")',
        "=IFERROR(F" + row + "-E" + row + ',"")',
        '="' + d[1] + '"',
      ],
    ]);
  });
  rs.getRange("A21:G21").setFormulas([
    [
      '="All days"',
      '=""',
      "=SUM(C14:C20)",
      '=IFERROR(COUNTIF(Daily!E2:E,"Fully")/C21,"")',
      '=IFERROR(AVERAGEIF(Daily!E2:E,"<>Skipped",Daily!H2:H),"")',
      '=IFERROR(AVERAGEIF(Daily!E2:E,"<>Skipped",Daily!I2:I),"")',
      '=IFERROR(F21-E21,"")',
    ],
  ]);
  rs.getRange("A21:H21").setFontWeight("bold");
  rs.getRange("D14:D21").setNumberFormat("0%");
  rs.getRange("E14:G21").setNumberFormat("0.0");
  rs.setColumnWidth(1, 230);
  rs.setColumnWidth(2, 190);
}

function makeSheet(ss, name, headers) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }
  return sh;
}

function doGet() {
  return out({ ok: true, msg: "Savour the Local script is running." });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const d = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const code = String(d.code || "")
      .trim()
      .toUpperCase();
    const recruiter = lookupCode(ss, code);
    if (recruiter === null)
      return out({ ok: false, error: "Unknown participant code. Check it with your researcher." });
    const day = Number(d.day);
    const now = new Date();

    if (d.type === "survey") {
      if (day !== 0 && day !== 8) return out({ ok: false, error: "Bad survey day" });
      const items = (d.items || []).map(Number);
      if (items.length !== 12 || items.some((v) => !(v >= 1 && v <= 5)))
        return out({ ok: false, error: "Please answer all 12 questions." });
      const p = POS.reduce((a, i) => a + items[i], 0),
        n = NEG.reduce((a, i) => a + items[i], 0);
      ss.getSheetByName("Surveys").appendRow(
        [now, code, recruiter, day === 0 ? "Day 0 (before)" : "Final (after Day 7)"].concat(items, [
          p,
          n,
          p - n,
          clean(d.changed, 400),
          clean(d.favourite, 400),
        ]),
      );
      return out({ ok: true });
    }

    if (d.type === "daily") {
      if (!(day >= 1 && day <= 7)) return out({ ok: false, error: "Bad day number" });
      const mb = Number(d.moodBefore),
        ma = Number(d.moodAfter);
      if (!(mb >= 1 && mb <= 10) || !(ma >= 1 && ma <= 10))
        return out({ ok: false, error: "Bad mood rating" });
      let photoUrl = "";
      if (d.photo && PHOTO_FOLDER_ID) {
        const b64 = String(d.photo).split(",")[1] || "";
        if (b64.length > 2000000) return out({ ok: false, error: "Photo too large" });
        const blob = Utilities.newBlob(
          Utilities.base64Decode(b64),
          "image/jpeg",
          code + "_day" + day + "_" + now.getTime() + ".jpg",
        );
        photoUrl = DriveApp.getFolderById(PHOTO_FOLDER_ID).createFile(blob).getUrl();
      }
      ss.getSheetByName("Daily").appendRow([
        now,
        code,
        recruiter,
        day,
        clean(d.did, 10),
        clean(d.food, 80),
        clean(d.why, 200),
        mb,
        ma,
        ma - mb,
        clean(d.notice, 500),
        clean(d.feel, 500),
        photoUrl,
      ]);
      return out({ ok: true });
    }

    return out({ ok: false, error: "Unknown request" });
  } catch (err) {
    console.error(err);
    return out({
      ok: false,
      error: "Server error (" + (err && err.message ? err.message : err) + ")",
    });
  } finally {
    lock.releaseLock();
  }
}

/** Returns the group member who recruited this code, or null if the code isn't on the Codes tab. */
function lookupCode(ss, code) {
  const sh = ss.getSheetByName("Codes");
  if (!sh || sh.getLastRow() < 2) return null;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
  for (const r of rows) if (String(r[0]).trim().toUpperCase() === code) return String(r[1] || "");
  return null;
}

/** Stops text being treated as a formula in the sheet, and trims it to a max length. */
function clean(v, max) {
  let s = String(v || "").slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
