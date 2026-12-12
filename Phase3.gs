// Phase 3 source import, monitoring, and cover letter retention.
var PHASE3_COVER_LETTER_MARKER = "Auto E-Mail Loker:generated-cover-letter:v1";

function getEmailQueue_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName("Email Queue") || spreadsheet.getSheetByName("RAW-lOKER EMAIL");
  if (!sheet) throw new Error("Tab Email Queue atau RAW-lOKER EMAIL tidak ditemukan.");
  return sheet;
}

function parseJobSourceUrl_(value) {
  if (typeof value !== "string" || value.length > 2048) throw new Error("URL sumber tidak valid.");
  var match = /^https:\/\/((?:www\.|m\.)?(?:instagram\.com|linkedin\.com))(\/[^?#\s]*)(?:[?#][^\s]*)?$/i.exec(value.trim());
  if (match) {
    var path = match[2];
    if (/instagram\.com$/i.test(match[1])) {
      var post = /^\/(?:[a-zA-Z0-9._]{1,30}\/)?(p|reels?)\/([A-Za-z0-9_-]{1,100})\/?$/.exec(path);
      if (post && !path.startsWith("/share/")) {
        return { platform: "Instagram", postId: post[2], url: "https://www.instagram.com/" + (post[1] === "p" ? "p" : "reel") + "/" + post[2] + "/" };
      }
      if (/^\/share\/(?:[pr]\/|reel\/)?[a-zA-Z0-9_-]{1,100}\/?$/.test(path)) {
        return { platform: "Instagram", url: "https://www.instagram.com" + path };
      }
    } else if (/^\/(?:jobs\/view|posts)\/[A-Za-z0-9_-]{1,300}\/?$/.test(path)) {
      return { platform: "LinkedIn", url: "https://www.linkedin.com" + path.replace(/\/$/, "") + "/" };
    }
  }
  throw new Error("Masukkan tautan HTTPS posting/reel Instagram atau lowongan/posting LinkedIn.");
}

function readJobSourceWithApify_(source) {
  if (source.platform === "LinkedIn") {
    return { parts: [], imageCount: 0, caption: "", message: "Tempel deskripsi atau unggah screenshot untuk tautan LinkedIn ini." };
  }

  if (!source.postId) {
    var target = resolveInstagramShare_(source.url);
    if (!target) return instagramFallback_("Tautan berbagi belum mengarah ke posting yang bisa dibaca. Coba salin tautan dari posting aslinya.");
    source.postId = target.postId;
    source.url = target.url;
  }
  var token = (PropertiesService.getScriptProperties().getProperty("APIFY_TOKEN") || "").trim();
  if (token) return readApifyInstagram_(source, token);
  var connected = readConnectedInstagram_(source);
  if (connected && connected.parts.length) return connected;
  var publicPost = readPublicInstagram_(source);
  if (!publicPost.parts.length) publicPost.message += " Untuk memakai Apify, isi APIFY_TOKEN di Script Properties.";
  return publicPost;
}

function readApifyInstagram_(source, token) {
  var endpoint = "https://api.apify.com/v2/acts/apify~instagram-post-scraper/run-sync-get-dataset-items?timeout=90";
  var items;
  try {
    var response = UrlFetchApp.fetch(endpoint, {
      method: "post", contentType: "application/json", followRedirects: false, muteHttpExceptions: true,
      headers: { Authorization: "Bearer " + token },
      payload: JSON.stringify({ username: [source.url] })
    });
    var status = response.getResponseCode();
    if (status === 401 || status === 403) return instagramFallback_("Apify menolak akses. Periksa token dan izin actor.");
    if (status === 402) return instagramFallback_("Saldo atau batas penggunaan Apify tidak mencukupi.");
    if (status === 429) return instagramFallback_("Batas permintaan Apify tercapai. Coba lagi nanti.");
    if (status !== 200 && status !== 201) return instagramFallback_("Apify belum memberikan hasil (HTTP " + status + "). Periksa Runs di Apify.");
    items = JSON.parse(response.getContentText());
  } catch (err) {
    return instagramFallback_("Respons Apify belum tersedia. Periksa Runs di Apify.");
  }
  var post = Array.isArray(items) && items.find(function(item) {
    if (!item || item.error) return false;
    if (item.shortCode) return item.shortCode === source.postId;
    try { return parseJobSourceUrl_(item.url).postId === source.postId; } catch (err) { return false; }
  });
  if (!post) return instagramFallback_("Posting yang cocok tidak ditemukan di hasil Apify. Periksa apakah posting masih publik.");
  var caption = typeof post.caption === "string" ? post.caption.trim().slice(0,10000) : "";
  var urls = (Array.isArray(post.images) ? post.images : []).concat(
    (Array.isArray(post.childPosts) ? post.childPosts : []).map(function(child){return child && child.displayUrl;})
  ).filter(function(url){return typeof url === "string" && url;});
  urls = Array.from(new Set(urls));
  var coverOnly = post.type === "Sidecar" && !urls.length;
  var parts = caption ? [{text:caption}] : [];
  var count = 0, budget = 6 * 1024 * 1024;
  function addImage(url) {
    var image = readInstagramImage_(url,budget);
    if (!image) return;
    parts.push({inline_data:image.data});
    count++;
    budget -= image.size;
  }
  urls.slice(0,4).forEach(addImage);
  if (!count && post.displayUrl) { addImage(post.displayUrl); coverOnly = post.type === "Sidecar"; }
  if (!parts.length) return instagramFallback_("Apify menemukan posting, tetapi caption dan gambarnya belum terbaca.");
  var note = "Apify membaca " + (caption ? "caption dan " : "") + count + " gambar.";
  if (coverOnly && count) note += " Hanya sampul carousel yang tersedia.";
  else if (urls.length > count) note += " Sebagian media belum terbaca.";
  return {parts:parts, caption:caption, imageCount:count, message:note};
}

function instagramFallback_(reason) {
  return { parts: [], imageCount: 0, caption: "", message: reason + " Kamu juga bisa menambahkan caption atau screenshot." };
}

function resolveInstagramShare_(url) {
  try {
    var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: false });
    if ([301, 302, 303, 307, 308].indexOf(response.getResponseCode()) === -1) return null;
    var location = getInstagramRedirect_(response);
    return location ? parseJobSourceUrl_(location) : null;
  } catch (err) {
    return null;
  }
}

function getInstagramRedirect_(response) {
  var headers = response.getHeaders();
  var location = headers.Location || headers.location || "";
  if (/^\/(?!\/)/.test(location)) location = "https://www.instagram.com" + location;
  var target = parseJobSourceUrl_(location);
  if (target.platform !== "Instagram" || !target.postId) return "";
  return location.split(/[?#]/)[0];
}

function decodeInstagramHtml_(value) {
  var named = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
  return value.replace(/&(amp|quot|apos|lt|gt|nbsp|#x[0-9a-f]+|#\d+);/gi, function (entity, code) {
    if (code[0] !== "#") return named[code.toLowerCase()];
    var numeric = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return numeric > 0 && numeric <= 0x10ffff ? String.fromCodePoint(numeric) : "";
  });
}

function instagramTagAttributes_(tag) {
  var attrs = Object.create(null);
  var pattern = /([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  var match;
  while ((match = pattern.exec(tag))) attrs[match[1].toLowerCase()] = decodeInstagramHtml_(match[2] || match[3] || "");
  return attrs;
}

function readPublicInstagram_(source) {
  var fallback = instagramFallback_("Instagram belum menyediakan caption atau foto publik untuk tautan ini.");
  try {
    var options = { muteHttpExceptions: true, followRedirects: false };
    var response = UrlFetchApp.fetch(source.url, options);
    if ([301, 302, 303, 307, 308].indexOf(response.getResponseCode()) !== -1) {
      var destination = getInstagramRedirect_(response);
      if (!destination || parseJobSourceUrl_(destination).postId !== source.postId) return fallback;
      response = UrlFetchApp.fetch(destination, options);
    }
    if (response.getResponseCode() !== 200) return fallback;
    var head = response.getContentText().slice(0, 1000000).split(/<\/head\s*>/i)[0];
    var tags = head.match(/<(?:meta|link)\s+(?:"[^"]*"|'[^']*'|[^'">])+>/gi) || [];
    var meta = Object.create(null);
    tags.forEach(function (tag) {
      var attrs = instagramTagAttributes_(tag);
      if (attrs.property && attrs.content) meta[attrs.property.toLowerCase()] = attrs.content;
      if (attrs.rel === "canonical") meta.canonical = attrs.href;
    });
    var canonical = parseJobSourceUrl_(meta["og:url"] || meta.canonical);
    if (canonical.postId !== source.postId) return fallback;

    var caption = (meta["og:description"] || "").trim();
    var loginCopy = /^(?:log in|sign up|welcome back|see instagram photos|login|masuk ke instagram)\b/i;
    if (loginCopy.test(caption) || loginCopy.test(meta["og:title"] || "")) return fallback;
    // Instagram often prefixes the quoted caption with likes, comments and a date.
    var quoted = /:\s*["“]([\s\S]+)["”]\.?$/.exec(caption);
    if (quoted) caption = quoted[1].trim();
    if (!quoted && /^(?:[\d.,]+[km]? likes?,|[\d.,]+ suka,)/i.test(caption)) caption = "";
    caption = caption.slice(0, 10000);
    var parts = caption ? [{ text: "CAPTION PRATINJAU INSTAGRAM:\n" + caption }] : [];
    var imageUrl = meta["og:image"];
    var image = imageUrl && !/^https:\/\/static\./i.test(imageUrl) && readInstagramImage_(imageUrl, 6 * 1024 * 1024);
    if (image) parts.push({ inline_data: image.data });
    if (!parts.length) return fallback;
    return { parts: parts, caption: caption, imageCount: image ? 1 : 0,
      message: "Diambil dari pratinjau publik Instagram. Caption bisa terpotong dan foto berikutnya di carousel bisa tidak terlihat." };
  } catch (err) {
    return fallback;
  }
}

function readConnectedInstagram_(source) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty("INSTAGRAM_ACCESS_TOKEN");
  var accountId = props.getProperty("INSTAGRAM_ACCOUNT_ID");
  var version = props.getProperty("INSTAGRAM_API_VERSION") || "v27.0";
  if (!token || !/^\d+$/.test(accountId || "") || !/^v\d+\.\d+$/.test(version)) {
    return null;
  }

  var fields = "permalink,caption,media_type,media_url,thumbnail_url,children{media_type,media_url,thumbnail_url}";
  var album;
  try {
    var response = UrlFetchApp.fetch("https://graph.instagram.com/" + version + "/" + accountId +
      "/media?limit=100&fields=" + encodeURIComponent(fields), {
        headers: { Authorization: "Bearer " + token },
        muteHttpExceptions: true,
        followRedirects: false
      });
    if (response.getResponseCode() === 200) album = JSON.parse(response.getContentText());
  } catch (err) {
    album = null;
  }
  if (!album || !Array.isArray(album.data)) {
    return null;
  }

  var media = album.data.find(function (item) {
    try { return parseJobSourceUrl_(item.permalink).postId === source.postId; }
    catch (err) { return false; }
  });
  if (!media) {
    return null;
  }

  var caption = typeof media.caption === "string" ? media.caption.trim().substring(0, 10000) : "";
  var parts = caption ? [{ text: "CAPTION INSTAGRAM EKSTERNAL:\n" + caption }] : [];
  var children = media.children && Array.isArray(media.children.data) ? media.children.data : [media];
  var remainingBytes = 6 * 1024 * 1024;
  var imageCount = 0;
  children.slice(0, 4).forEach(function (child) {
    if (!child) return;
    var imageUrl = child.media_type === "VIDEO" ? child.thumbnail_url : child.media_url;
    var image = readInstagramImage_(imageUrl, remainingBytes);
    if (image) {
      remainingBytes -= image.size;
      imageCount++;
      parts.push({ inline_data: image.data });
    }
  });

  return {
    parts: parts,
    caption: caption,
    imageCount: imageCount,
    message: parts.length
      ? (imageCount < children.length ? "Sebagian media Instagram tidak tersedia. Tambahkan screenshot bila diperlukan." : "")
      : "Posting ditemukan, tetapi caption dan gambar tidak tersedia. Tempel caption atau unggah screenshot."
  };
}

function readInstagramImage_(url, limit) {
  if (typeof url !== "string" || !/^https:\/\/(?:[a-z0-9-]+\.)+(?:cdninstagram\.com|fbcdn\.net)\//i.test(url) || limit <= 0) return null;
  try {
    var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: false });
    if (response.getResponseCode() !== 200) return null;
    var blob = response.getBlob();
    var mime = blob.getContentType();
    if (["image/jpeg", "image/png", "image/webp"].indexOf(mime) === -1) return null;
    var bytes = blob.getBytes();
    if (!bytes.length || bytes.length > limit) return null;
    return { size: bytes.length, data: { mime_type: mime, data: Utilities.base64Encode(bytes) } };
  } catch (err) {
    return null;
  }
}

function hasPostingText_(value) {
  var prose = String(value || "").replace(/(?:https?:\/\/|www\.|(?:[a-z0-9-]+\.)+[a-z]{2,}\/)[^\s<>]+/gi, " ")
    .replace(/\b(?:ini|nih|link(?:nya)?|tautan(?:nya)?|loker|lowongan|sumber|posting(?:an)?|caption)\b/gi, " ");
  return /[\p{L}\p{N}]/u.test(prose);
}

function hasSourceFormUrl_(evidence, value) {
  var urls = evidence.match(/https?:\/\/[^\s<>"']+/gi) || [];
  return urls.some(function (url) { return url === value || url.replace(/[.,;)]+$/, "") === value; });
}

function checkSourceDraft_(data, evidence) {
  function normalize(value) { return value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim(); }
  var corpus = normalize(evidence);
  function hasQuote(value, text) {
    text = text || corpus;
    var phrase = normalize(value);
    if (!phrase || phrase === "-") return false;
    var start = text.indexOf(phrase);
    while (start >= 0) {
      if (!/[\p{L}\p{N}]/u.test(text.charAt(start - 1)) &&
          !/[\p{L}\p{N}]/u.test(text.charAt(start + phrase.length))) return true;
      start = text.indexOf(phrase, start + 1);
    }
    return false;
  }
  var prose = corpus.replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+/g, " ").trim();
  if (!prose || !hasQuote(data.posisi, prose) || !hasQuote(data.source_evidence)) return "posisi atau kutipan lowongan";
  if (data.perusahaan !== "-" && !hasQuote(data.perusahaan, prose)) return "nama perusahaan";
  if (data.link_gform !== "-" && !hasSourceFormUrl_(evidence, data.link_gform)) return "tautan formulir";
  if (data.job_deadline !== "-" && !hasQuote(data.job_deadline)) return "tenggat lamaran";
  if (data.job_requirements !== "-" && !data.job_requirements.split(/\n/).filter(Boolean).every(function (line) { return hasQuote(line); })) return "persyaratan lowongan";
  return "";
}

// Use the instruction immediately preceding an address, including a poster line break.
function readApplicationChannels_(text) {
  var applications = new Set();
  var inquiries = new Set();
  var pattern = /[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
  var match;
  var previousEnd = 0;
  while ((match = pattern.exec(text))) {
    var address = match[0].toLowerCase();
    var lead = text.slice(Math.max(previousEnd, match.index - 140), match.index).trimEnd();
    previousEnd = pattern.lastIndex;
    if (/\b(?:inquir(?:y|ies)|pertanyaan|narahubung|contact person|informasi lebih lanjut)\s*[:\-]?$/i.test(lead)) inquiries.add(address);
    else if (/\b(?:send|submit|email|kirim(?:kan)?)\s+(?:(?:us|your|anda|berkas|surat)\s+)*(?:cv|resume|application|lamaran)(?:\s+(?:anda|ke|to|via|email|at|alamat))*\s*[:\-]?$/i.test(lead)) applications.add(address);
  }
  return { applications: Array.from(applications), inquiries: Array.from(inquiries) };
}

function reconcileSourceMail_(data, evidence) {
  var matches = evidence.replace(/https?:\/\/\S+/gi, " ").match(/[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi) || [];
  var allowed = new Map();
  matches.forEach(function (address) {
    if (normalizeEmailList_(address)) allowed.set(address.toLowerCase(), address);
  });
  var issues = [];
  function readField(value, label) {
    if (/^(?:-|n\/a|none|tidak ada)?$/i.test(value.trim())) return "-";
    var verified = new Set();
    var missing = false;
    value.split(/[,;\n]+/).forEach(function (part) {
      var key = part.trim().toLowerCase();
      if (allowed.has(key)) verified.add(allowed.get(key));
      else if (key) missing = true;
    });
    if (missing) issues.push("Ada alamat " + label + " yang tidak cocok dengan teks sumber.");
    return Array.from(verified).join(",") || "-";
  }
  data.email = readField(data.email, "penerima");
  data.email_cc = readField(data.email_cc, "CC");
  if (data.email === "-" && !issues.length) issues.push("Alamat penerima belum ditemukan.");
  return { issues: issues, addresses: Array.from(allowed.values()) };
}

function validateExtraDocument_(extraDoc) {
  if (typeof extraDoc !== "object" || typeof extraDoc.name !== "string" ||
      extraDoc.name.length > 255 || /[\x00-\x1F\x7F/\\]/.test(extraDoc.name) ||
      !/\.(pdf|docx?|xlsx?|csv|jpe?g|png|txt)$/i.test(extraDoc.name) ||
      (extraDoc.mimeType != null && typeof extraDoc.mimeType !== "string")) {
    throw new Error("Nama atau jenis lampiran tambahan tidak didukung.");
  }
  var mime = getExtraAttachmentMime_(extraDoc.name, extraDoc.mimeType);
  validateBase64Upload_(extraDoc.base64, "Lampiran tambahan");
  return mime;
}

function isFormApplication_(data) {
  return data.is_gform || /^https?:\/\//i.test(data.link_gform);
}

function previewSourceDraft_(data, message, settings, source, input, extraName, mail) {
  var token = Utilities.getUuid();
  extraName = settings.saveToSheet && typeof extraName === "string" ? extraName.slice(0, 255) : "";
  var choices = settings.recipientReview && settings.saveToSheet && (!isFormApplication_(data) || settings.dualChannel) ? mail.addresses : [];
  var cached = JSON.stringify({ recipientChoices: choices, data: data, message: message, settings: settings, sourceUrl: source.url, extraName: extraName });
  if (cached.length > 30000) throw new Error("Draf terlalu panjang untuk disimpan sementara.");
  CacheService.getUserCache().put("phase3-evidence:" + token, cached, 1200);
  var labels = { cv: "CV", surat: "Surat Lamaran PDF", ijazah: "Ijazah", transkrip: "Transkrip", pkpa_upa: "Sertifikat PKPA/UPA" };
  var attachments = settings.saveToSheet ? Object.keys(labels).filter(function (key) {
    return settings.attachments[key] && (key !== "surat" || settings.coverLetterLang !== "NONE");
  }).map(function (key) { return labels[key]; }) : [];
  if (extraName) attachments.push(extraName);
  var images = [];
  var imageBudget = 800000;
  input.parts.forEach(function (part) {
    if (!part.inline_data || part.inline_data.data.length > imageBudget) return;
    imageBudget -= part.inline_data.data.length;
    images.push("data:" + part.inline_data.mime_type + ";base64," + part.inline_data.data);
  });
  return JSON.stringify({
    status: "PREVIEW",
    token: token,
    platform: source.platform,
    sourceUrl: source.url,
    sourceNotice: [input.message, settings.pendingQr ? "Periksa QR pada poster untuk mengetahui langkah berikutnya." : ""].filter(Boolean).join(" "),
    caption: input.caption,
    description: input.description,
    posterText: input.posterText,
    imageCount: input.imageCount,
    images: images,
    saveToSheet: settings.saveToSheet,
    company: data.perusahaan,
    position: data.posisi,
    to: data.email,
    cc: data.email_cc,
    subject: data.subjek,
    body: message,
    requirements: data.job_requirements,
    deadline: data.job_deadline,
    evidence: data.source_evidence,
    notes: data.catatan_ai,
    formUrl: data.link_gform,
    isForm: isFormApplication_(data),
    dualChannel: !!settings.dualChannel,
    optionalForm: !!settings.optionalForm,
    recipientReady: !settings.recipientReview && !!normalizeEmailList_(data.email),
    recipientIssues: mail.issues,
    recipientChoices: choices,
    attachments: attachments
  });
}

function simpanDrafImpor(token, extraDoc, recipients, edits) {
  if (typeof token !== "string" || !/^[\da-f-]{36}$/i.test(token)) throw new Error("Draf impor tidak valid. Buat pratinjau lagi.");
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error("Proses lain sedang berjalan. Coba lagi.");
  try {
    var cache = CacheService.getUserCache();
    var key = "phase3-evidence:" + token;
    if (PropertiesService.getScriptProperties().getProperty(draftKey_(token))) throw new Error("Hentikan hitungan dengan Edit sebelum menyimpan manual.");
    var cached = cache.get(key);
    if (!cached) throw new Error("Draf sudah disimpan atau kedaluwarsa. Buat pratinjau baru jika perlu.");
    var draft = JSON.parse(cached);
    if ((extraDoc && extraDoc.name || "") !== draft.extraName) throw new Error("Lampiran berbeda dari pratinjau. Buat pratinjau lagi.");
    if (edits) {
      if (!["company","position","subject","body","to","cc","url"].every(function(k){return typeof edits[k]==="string" && edits[k].length<=16000;})) throw new Error("Isian draf tidak valid.");
      if (!edits.position.trim() || !edits.subject.trim() || !edits.body.trim()) throw new Error("Isi posisi, subjek, dan pesan.");
      var to=normalizeEmailList_(edits.to.trim()), cc=normalizeEmailList_(edits.cc.trim());
      if(to===null || cc===null) throw new Error("Format penerima atau CC salah.");
      if(edits.url && !/^https?:\/\/[^\s/@?#]+(?:[/?#][^\s]*)?$/i.test(edits.url)) throw new Error("URL pendaftaran tidak valid.");
      var replacements=[[draft.data.perusahaan,edits.company],[draft.data.posisi,edits.position]];
      Object.keys(draft.data.surat_lamaran || {}).forEach(function(k){
        var text=draft.data.surat_lamaran[k];
        if(typeof text==="string") replacements.forEach(function(pair){if(pair[0] && pair[0]!=="-") text=text.split(pair[0]).join(pair[1]);});
        draft.data.surat_lamaran[k]=text;
      });
      draft.data.perusahaan=edits.company || "-"; draft.data.posisi=edits.position;
      draft.data.email=to || "-"; draft.data.email_cc=cc || "-"; draft.data.subjek=edits.subject;
      draft.message=edits.body; draft.data.link_gform=edits.url || "-";
      draft.settings.recipientReview=!to;
    }
    if (recipients != null) {
      if (!draft.settings.recipientReview || !Array.isArray(draft.recipientChoices) ||
          !Array.isArray(recipients.to) || !recipients.to.length || !Array.isArray(recipients.cc)) {
        throw new Error("Pilih minimal satu penerima dari teks sumber.");
      }
      var selected = recipients.to.concat(recipients.cc);
      if (new Set(selected).size !== selected.length || !selected.every(function (address) {
        return draft.recipientChoices.indexOf(address) >= 0 && !!normalizeEmailList_(address);
      })) throw new Error("Gunakan alamat dari daftar sumber dan pilih satu peran per alamat.");
      draft.data.email = recipients.to.join(",");
      draft.data.email_cc = recipients.cc.join(",") || "-";
      draft.settings.recipientReview = false;
      draft.data.catatan_ai = (draft.data.catatan_ai === "-" ? "" : draft.data.catatan_ai + " ") +
        "Penerima dan CC ditetapkan pengguna dari teks sumber.";
    }
    if (draft.settings.recipientReview && !isFormApplication_(draft.data)) {
      draft.data.catatan_ai = (draft.data.catatan_ai === "-" ? "" : draft.data.catatan_ai + " ") +
        "Periksa kolom penerima dan CC sebelum mengaktifkan pengiriman.";
    }
    var result = persistApplication_(draft.data, draft.message, draft.settings, extraDoc, draft.sourceUrl);
    cache.remove(key);
    return result;
  } finally {
    lock.releaseLock();
  }
}

function getDashboardPhase3() {
  var spreadsheet = getQueueSpreadsheet_();
  var queue = getEmailQueue_(spreadsheet);
  var rows = queue.getLastRow() > 1 ? queue.getRange(2, 1, queue.getLastRow() - 1, 15).getValues() : [];
  var count = { recorded: 0, ready: 0, sent: 0, other: 0 };
  var recent = [];
  rows.reverse().forEach(function (row) {
    if (!row[0] && !row[2]) return;
    count.recorded++;
    var status = String(row[5] || "").trim().toUpperCase();
    var group = "other";
    if (status === "TERKIRIM") group = "sent";
    else if (!status && normalizeEmailList_(String(row[1] || "").trim()) &&
        normalizeEmailList_(String(row[12] || "").trim()) !== null) group = "ready";
    count[group]++;
    if (recent.length < 5) {
      var label = { ready: "Siap kirim", sent: "Terkirim", other: "Perlu ditinjau" }[group];
      if (status === "SEDANG_DIPROSES") label = "Sedang diproses";
      if (status === "PERLU_ISI_GFORM") label = "Isi formulir";
      if (status === "PERLU_VERIFIKASI_EMAIL") label = "Periksa email";
      if (status.indexOf("BUTUH_DOKUMEN") === 0) label = "Lengkapi dokumen";
      if (status.indexOf("GAGAL") === 0) label = "Gagal dikirim";
      var formState = String(row[14] || "").split(" | ")[0];
      if (formState === "QR_PERLU_DICEK") label += " · Periksa QR";
      if (formState === "FORM_MENUNGGU") label += " · Isi formulir";
      if (formState === "FORM_BUTUH_DOKUMEN") label += " · Lengkapi dokumen formulir";
      recent.push({ company: String(row[0] || "—"), position: String(row[2] || "—"), status: label });
    }
  });

  var cv = { activeName: "", count: null };
  var current = PropertiesService.getScriptProperties().getProperty("ID_CV");
  try {
    var active = current && DriveApp.getFileById(current);
    if (active && !active.isTrashed()) cv.activeName = active.getName();
  } catch (err) {
    cv.activeName = "";
  }
  var cvFolderId = PropertiesService.getScriptProperties().getProperty("CV_HISTORY_FOLDER_ID");
  if (cvFolderId) {
    try {
      var files = DriveApp.getFolderById(cvFolderId).getFiles();
      var cvIds = new Set();
      if (cv.activeName) cvIds.add(current);
      var allowed = ["application/pdf", "application/vnd.google-apps.document", "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
      while (files.hasNext()) {
        var file = files.next();
        if (!file.isTrashed() && allowed.indexOf(file.getMimeType()) !== -1) cvIds.add(file.getId());
      }
      cv.count = cvIds.size;
    } catch (err) {
      cv.count = null;
    }
  }
  return { queue: count, cv: cv, recent: recent };
}

function getJakartaRetentionCutoff_(now) {
  var parts = Utilities.formatDate(now, "Asia/Jakarta", "yyyy-MM-dd").split("-").map(Number);
  var targetMonth = parts[1] - 4;
  var endOfMonth = new Date(Date.UTC(parts[0], targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(parts[0], targetMonth, Math.min(parts[2], endOfMonth), -7));
}

function scanCoverLetterRetention_(moveToTrash, now) {
  var folderId = getConfig_().coverLetterFolderId;
  if (!folderId) throw new Error("Isi COVER_LETTER_FOLDER_ID agar retensi hanya memeriksa folder surat yang ditetapkan.");
  var queue = getEmailQueue_(getQueueSpreadsheet_());
  var protectedIds = new Set();
  var sentCoverLetterIds = new Set();
  if (queue.getLastRow() > 1) {
    if (queue.getLastColumn() < 16) throw new Error("Retensi berhenti karena skema antrean belum memiliki kolom PDF.");
    queue.getRange(2, 6, queue.getLastRow() - 1, 11).getValues().forEach(function (row) {
      if (String(row[0] || "").trim().toUpperCase() === "TERKIRIM") {
        if (row[10]) sentCoverLetterIds.add(String(row[10]).trim());
        return;
      }
      [row[5], row[10]].forEach(function (id) { if (id) protectedIds.add(String(id).trim()); });
    });
  }
  var files = DriveApp.getFolderById(folderId).getFilesByType("application/pdf");
  var cutoff = getJakartaRetentionCutoff_(now);
  var stats = { eligible: 0, trashed: 0, failed: 0 };
  while (files.hasNext()) {
    var file = files.next();
    if (file.isTrashed() || file.getDateCreated() >= cutoff || protectedIds.has(file.getId())) continue;
    var legacyCoverLetter = sentCoverLetterIds.has(file.getId()) && /^Surat_Lamaran_.+\.pdf$/i.test(file.getName());
    if (file.getDescription() !== PHASE3_COVER_LETTER_MARKER && !legacyCoverLetter) continue;
    stats.eligible++;
    if (moveToTrash) {
      try {
        file.setTrashed(true);
        stats.trashed++;
      } catch (err) {
        stats.failed++;
      }
    }
  }
  return stats;
}

function previewRetensiSuratLamaran_() {
  var result = scanCoverLetterRetention_(false, new Date());
  console.log(JSON.stringify(result));
  return result;
}

function rapikanSuratLamaranTerjadwal_() {
  if (PropertiesService.getScriptProperties().getProperty("COVER_LETTER_RETENTION_MODE") !== "TRASH") return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    console.log(JSON.stringify(scanCoverLetterRetention_(true, new Date())));
  } finally {
    lock.releaseLock();
  }
}

function pasangTriggerRetensiSuratLamaran_() {
  if (!getConfig_().coverLetterFolderId) throw new Error("Isi COVER_LETTER_FOLDER_ID sebelum memasang trigger.");
  var handler = "rapikanSuratLamaranTerjadwal_";
  var installed = ScriptApp.getProjectTriggers().some(function (trigger) { return trigger.getHandlerFunction() === handler; });
  if (!installed) ScriptApp.newTrigger(handler).timeBased().atHour(3).everyDays(1).inTimezone("Asia/Jakarta").create();
}

function withQueueLock_(work) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return work(); } finally { lock.releaseLock(); }
}

function draftKey_(token) {
  if (!/^[a-f0-9-]{36}$/i.test(token)) throw new Error("ID draf tidak valid.");
  return "pendingJob:" + token;
}

function installDraftWorker_() {
  if (!ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction() === "finishPendingDrafts_";}))
    ScriptApp.newTrigger("finishPendingDrafts_").timeBased().everyMinutes(1).create();
}

function armDraft(token, extra) {
  return withQueueLock_(function(){return armDraftLocked_(token,extra);});
}

function armDraftLocked_(token,extra){
    var key = draftKey_(token), props = PropertiesService.getScriptProperties();
    var existing = props.getProperty(key);
    if (existing) return JSON.parse(existing).due;
    var raw = CacheService.getUserCache().get("phase3-evidence:" + token);
    if (!raw) throw new Error("Pratinjau kedaluwarsa.");
    var draft = JSON.parse(raw);
    if (!draft.settings.saveToSheet || (extra && extra.name || "") !== draft.extraName) throw new Error("Lampiran atau opsi draf berubah.");
    if (extra) validateExtraDocument_(extra);
    installDraftWorker_();
    var file = DriveApp.createFile(Utilities.newBlob(JSON.stringify({draft:draft,extra:extra}), "application/json", "Draf sementara " + token));
    var due = Date.now() + 10000;
    try { props.setProperty(key, JSON.stringify({due:due,file:file.getId()})); }
    catch (err) { file.setTrashed(true); throw err; }
    return due;
}

function applicationIdColumn_(sheet) {
  var last = Math.max(16,sheet.getLastColumn());
  var header = "Auto E-Mail Loker · ID";
  var col = sheet.getRange(1,1,1,last).getDisplayValues()[0].indexOf(header)+1;
  if (col) return col;
  if(last >= sheet.getMaxColumns()) sheet.insertColumnAfter(last);
  sheet.getRange(1,last+1).setValue(header);
  return last+1;
}

function savedDraftRow_(sheet, token) {
  if (sheet.getLastRow() < 2) return null;
  return sheet.getRange(2,applicationIdColumn_(sheet),sheet.getLastRow()-1,1).createTextFinder(token).matchEntireCell(true).findNext();
}

function finishDraft(token, action) {
  return withQueueLock_(function(){
    var key = draftKey_(token), props = PropertiesService.getScriptProperties();
    if (!["save","pause","cancel"].includes(action)) throw new Error("Pilihan tidak valid.");
    var record = props.getProperty(key);
    var sheet = getEmailQueue_(getQueueSpreadsheet_());
    var saved = savedDraftRow_(sheet,token);
    var result = JSON.stringify({status:"SUCCESS",message:"Lamaran sudah tercatat di Sheet."});
    if (saved) {
      var values=sheet.getRange(saved.getRow(),1,1,15).getDisplayValues()[0];
      result=JSON.stringify({status:"SUCCESS",sheetSaved:true,message:"Tersimpan di Sheet · "+(values[5] || "Email siap kirim"),
        is_gform:/^https?:/.test(values[13]),link_gform:values[13],optionalForm:values[14].startsWith("FORM_OPSIONAL")});
    }
    if (!record) {
      if (saved) return result;
      throw new Error("Draf tidak lagi menunggu.");
    }
    var job = JSON.parse(record);
    if (!saved && action === "save" && Date.now() < job.due) return JSON.stringify({status:"WAIT"});
    var file = DriveApp.getFileById(job.file);
    if (!saved) {
      var item = JSON.parse(file.getBlob().getDataAsString()), draft = item.draft;
      if (action === "cancel") {result=JSON.stringify({status:"CANCELLED"});}
      else if (action === "pause") {
        CacheService.getUserCache().put("phase3-evidence:" + token, JSON.stringify(draft),1200);
        result = JSON.stringify({status:"PAUSED"});
      } else {
        draft.settings.applicationId = token;
        result = persistApplication_(draft.data,draft.message,draft.settings,item.extra,draft.sourceUrl);
        SpreadsheetApp.flush();
      }
    }
    props.deleteProperty(key);
    if (action !== "pause" || saved) CacheService.getUserCache().remove("phase3-evidence:" + token);
    file.setTrashed(true);
    return result;
  });
}

function finishPendingDrafts_() {
  var props = PropertiesService.getScriptProperties().getProperties();
  Object.keys(props).filter(function(k){return k.indexOf("pendingJob:")===0 && JSON.parse(props[k]).due<=Date.now();}).forEach(function(k){
    try { finishDraft(k.slice(11),"save"); } catch(err) { console.error(String(err)); }
  });
}

function listApplicationRows() {
  return withQueueLock_(function(){
    var sheet=getEmailQueue_(getQueueSpreadsheet_()), last=sheet.getLastRow();
    if(last<2) return [];
    var col=applicationIdColumn_(sheet);
    var rows=sheet.getRange(2,1,last-1,col).getDisplayValues();
    var seen=new Set(), changed=false;
    var ids=rows.map(function(row){
      var id=row[col-1];
      if ((row[0] || row[2]) && (!id || seen.has(id))) {id=Utilities.getUuid(); changed=true;}
      seen.add(id); return [id];
    });
    if(changed) sheet.getRange(2,col,last-1,1).setValues(ids);
    return rows.map(function(row,i){
      if(!row[0] && !row[2]) return null;
      var note=row[14], id=ids[i][0];
      var mode=note.split(" | ")[0];
      var done=mode==="FORM_SELESAI", optional=mode==="FORM_OPSIONAL";
      var required=!done && !optional && (/^(FORM_MENUNGGU|FORM_BUTUH_DOKUMEN|AUTO_SUBMIT_READY|MODE_HELPER_MISSING_DOC)$/.test(mode) || /^PERLU_ISI_GFORM|^BUTUH_DOKUMEN/.test(row[5]) || /^https?:\/\//i.test(row[13]));
      return {id:id,company:row[0],position:row[2],url:row[13],required:required,optional:optional,done:done,
        email:row[5]==="TERKIRIM"?"Email terkirim":(!row[5] && normalizeEmailList_(row[1])?"Email siap kirim":(row[5] || "Periksa email"))};
    }).filter(Boolean).reverse();
  });
}

function changeApplication(id, action, value) {
  return withQueueLock_(function(){
    draftKey_(id);
    var sheet=getEmailQueue_(getQueueSpreadsheet_()), found=savedDraftRow_(sheet,id);
    if(!found) throw new Error("Lamaran sudah dihapus.");
    var row=found.getRow(), notes=sheet.getRange(row,15), note=String(notes.getValue());
    if(action==="delete") { sheet.deleteRow(row); return; }
    if(action==="link") {
      if(typeof value!=="string" || value.length>2048 || !/^https?:\/\/[^\s/@?#]+(?:[/?#][^\s]*)?$/i.test(value)) throw new Error("Masukkan URL web yang valid.");
      sheet.getRange(row,14).setValue(value);
    } else if(action==="done") {
      notes.setValue("FORM_SELESAI | "+note.replace(/^[^|]* \| /,""));
      var status=sheet.getRange(row,6);
      if(/^(PERLU_ISI_GFORM|BUTUH_DOKUMEN)/.test(status.getValue())) status.setValue("FORM_SELESAI");
    } else throw new Error("Pilihan tidak valid.");
  });
}
