const SUPABASE_URL = "https://dvuqwseeliqnmtuzrixi.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ZoPNA6W1pZH1xzoNqJNmJA_fAXLjE7P";
const DEFAULT_EMAIL_DOMAIN = "okul.local";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let allStudents = [];
let violationCounts = {};
let selectedStudent = null;
let selectedType = "Forma yok";
let selectedCategory = "Öneri";
let selectedClass = "Tümü";
let hasViolationToday = false;

// Türkçe karakterleri sadeleştir (arama ve kullanıcı adı için)
function normalizeTR(text) {
  return (text || "")
    .toString()
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .trim();
}

function usernameToEmail(input) {
  const raw = input.trim();
  if (raw.includes("@")) return raw.toLowerCase();
  return normalizeTR(raw).replace(/\s+/g, ".") + "@" + DEFAULT_EMAIL_DOMAIN;
}

function formatTeacherName(email) {
  if (!email) return "Öğretmen";
  return email
    .split("@")[0]
    .split(".")
    .map((p) => p.charAt(0).toLocaleUpperCase("tr-TR") + p.slice(1))
    .join(" ");
}

function formatDateTR(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("T")[0].split("-");
  return `${d}.${m}.${y}`;
}

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function sortClassNames(a, b) {
  const numA = parseInt(a, 10) || 99;
  const numB = parseInt(b, 10) || 99;
  if (numA !== numB) return numA - numB;
  return a.localeCompare(b, "tr-TR");
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
}

function hideSplash() {
  const splash = document.getElementById("splash-screen");
  if (!splash) return;
  splash.classList.add("hide");
  setTimeout(() => splash.remove(), 500);
}

function showScreen(name) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  document.getElementById("screen-" + name).classList.add("active");
  if (name === "check") {
    document.getElementById("auto-date-text").textContent = formatDateTR(getTodayISO());
  }
  if (name === "students") {
    renderClassChips();
    renderStudentList(document.getElementById("list-search").value);
  }
}

// Logoları tüm ekranlara yerleştir
const logoTpl = document.getElementById("school-logo-tpl");
document.querySelectorAll(".logo-slot").forEach((slot) => {
  slot.appendChild(logoTpl.content.cloneNode(true));
});

// Ekran geçiş butonları
document.querySelectorAll("[data-go]").forEach((btn) => {
  btn.addEventListener("click", () => showScreen(btn.dataset.go));
});

// Şifre göster/gizle
document.getElementById("toggle-pass").addEventListener("click", () => {
  const inp = document.getElementById("login-password");
  inp.type = inp.type === "password" ? "text" : "password";
});

// Veri yükleme
async function loadData() {
  const [stuRes, vRes] = await Promise.all([
    sb.from("ogrenciler").select("*").order("ad_soyad", { ascending: true }),
    sb.from("ihlaller").select("ogrenci_id")
  ]);

  if (!stuRes.error && stuRes.data) allStudents = stuRes.data;
  violationCounts = {};
  if (!vRes.error && vRes.data) {
    vRes.data.forEach((row) => {
      violationCounts[row.ogrenci_id] = (violationCounts[row.ogrenci_id] || 0) + 1;
    });
  }
}

async function onSignedIn(user) {
  currentUser = user;
  const teacherName = formatTeacherName(user.email);
  document.getElementById("welcome-user").textContent = `Hoş geldiniz, ${teacherName}`;
  await loadData();
  showScreen("home");
}

// Giriş işlemi
document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errBox = document.getElementById("login-error");
  const btn = document.getElementById("login-btn");
  errBox.classList.add("hidden");
  btn.disabled = true;
  btn.textContent = "Giriş yapılıyor...";

  const email = usernameToEmail(document.getElementById("login-username").value);
  const password = document.getElementById("login-password").value;

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  btn.disabled = false;
  btn.textContent = "Giriş Yap";

  if (error) {
    errBox.textContent = "Kullanıcı adı veya şifre hatalı.";
    errBox.classList.remove("hidden");
    return;
  }
  await onSignedIn(data.user);
});

// Çıkış
document.getElementById("logout-btn").addEventListener("click", async () => {
  await sb.auth.signOut();
  currentUser = null;
  selectedClass = "Tümü";
  document.getElementById("login-password").value = "";
  showScreen("login");
});

// Öğrenci arama (Kıyafet Kontrolü)
const checkSearch = document.getElementById("check-search");
const checkClear = document.getElementById("check-clear");
const searchResults = document.getElementById("search-results");
const studentDetail = document.getElementById("student-detail");

checkSearch.addEventListener("input", () => {
  const q = normalizeTR(checkSearch.value);
  checkClear.classList.toggle("hidden", !q);
  studentDetail.classList.add("hidden");

  if (!q) {
    searchResults.innerHTML = "";
    return;
  }

  const matches = allStudents.filter((s) =>
    normalizeTR(`${s.ad_soyad} ${s.sinif} ${s.okul_no || ""}`).includes(q)
  ).slice(0, 12);

  if (!matches.length) {
    searchResults.innerHTML = `<div class="result-item"><span class="result-meta">Öğrenci bulunamadı.</span></div>`;
    return;
  }

  searchResults.innerHTML = matches.map((s) => {
    const cnt = violationCounts[s.id] || 0;
    const badge = cnt > 0
      ? `<span class="badge-count">${cnt} ihlal</span>`
      : `<span class="badge-count badge-clean">Temiz</span>`;
    return `
      <button type="button" class="result-item" data-sid="${s.id}">
        <div>
          <div class="result-name">${s.ad_soyad}</div>
          <div class="result-meta">${s.sinif} • Okul No: ${s.okul_no || "-"}</div>
        </div>
        ${badge}
      </button>
    `;
  }).join("");

  searchResults.querySelectorAll("[data-sid]").forEach((btn) => {
    btn.addEventListener("click", () => selectStudent(btn.dataset.sid));
  });
});

checkClear.addEventListener("click", () => {
  checkSearch.value = "";
  checkClear.classList.add("hidden");
  searchResults.innerHTML = "";
  studentDetail.classList.add("hidden");
  checkSearch.focus();
});

async function selectStudent(id) {
  selectedStudent = allStudents.find((s) => s.id === id);
  if (!selectedStudent) return;

  checkSearch.value = selectedStudent.ad_soyad;
  checkClear.classList.remove("hidden");
  searchResults.innerHTML = "";
  studentDetail.classList.remove("hidden");

  document.getElementById("detail-name").textContent = selectedStudent.ad_soyad;
  document.getElementById("detail-meta").textContent = `${selectedStudent.sinif} • Okul No: ${selectedStudent.okul_no || "-"}`;

  const alertBox = document.getElementById("detail-alert");
  const todayLockBox = document.getElementById("detail-today-lock");
  const historyBox = document.getElementById("detail-history");
  const saveBtn = document.getElementById("save-violation-btn");

  alertBox.textContent = "Geçmiş kayıtlar kontrol ediliyor...";
  todayLockBox.classList.add("hidden");
  historyBox.innerHTML = "";
  hasViolationToday = false;
  saveBtn.disabled = true;
  saveBtn.textContent = "Kontrol ediliyor...";

  const { data, error } = await sb
    .from("ihlaller")
    .select("*")
    .eq("ogrenci_id", selectedStudent.id)
    .order("tarih", { ascending: false });

  if (error) {
    alertBox.textContent = "Kayıtlar alınamadı.";
    saveBtn.disabled = false;
    saveBtn.textContent = "Kıyafet İhlali Kaydet";
    return;
  }

  const today = getTodayISO();
  hasViolationToday = data.some((row) => row.tarih && row.tarih.split("T")[0] === today);

  if (hasViolationToday) {
    todayLockBox.classList.remove("hidden");
    saveBtn.disabled = true;
    saveBtn.textContent = "Bugün Zaten Kaydedildi";
  } else {
    saveBtn.disabled = false;
    saveBtn.textContent = "Kıyafet İhlali Kaydet";
  }

  if (!data.length) {
    alertBox.className = "alert-box clean";
    alertBox.textContent = "Geçmiş İhlal: Yok (İlk kez)";
    historyBox.innerHTML = "";
  } else {
    alertBox.className = "alert-box";
    const lastDate = formatDateTR(data[0].tarih);
    alertBox.textContent = `⚠ Geçmiş İhlal: ${data.length} kez (${lastDate})`;
    historyBox.innerHTML = data.map((row) =>
      `<div>• ${formatDateTR(row.tarih)} — ${row.ihlal_turu || "Kıyafet uygunsuz"}${row.aciklama ? " (" + row.aciklama + ")" : ""}</div>`
    ).join("");
  }
}

// İhlal türü seçimi
document.querySelectorAll("#violation-chips .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll("#violation-chips .chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    selectedType = chip.dataset.type;
  });
});

// İhlal kaydet (günde en fazla 1 ihlal)
document.getElementById("save-violation-btn").addEventListener("click", async () => {
  if (!selectedStudent) return;
  if (hasViolationToday) {
    showToast("Bu öğrenciye bugün zaten ihlal girildi.");
    return;
  }

  const btn = document.getElementById("save-violation-btn");
  btn.disabled = true;
  btn.textContent = "Kaydediliyor...";

  const note = document.getElementById("violation-note").value.trim();
  const { error } = await sb.from("ihlaller").insert({
    ogrenci_id: selectedStudent.id,
    tarih: getTodayISO(),
    ihlal_turu: selectedType,
    aciklama: note || null,
    ogretmen_email: currentUser?.email || null
  });

  if (error) {
    if (error.code === "23505" || (error.message && error.message.toLowerCase().includes("duplicate"))) {
      showToast("Bu öğrenciye bugün zaten ihlal girildi.");
      await selectStudent(selectedStudent.id);
      return;
    }
    btn.disabled = false;
    btn.textContent = "Kıyafet İhlali Kaydet";
    showToast("Kayıt sırasında hata oluştu!");
    return;
  }

  violationCounts[selectedStudent.id] = (violationCounts[selectedStudent.id] || 0) + 1;
  document.getElementById("violation-note").value = "";
  showToast("İhlal kaydedildi!");
  await selectStudent(selectedStudent.id);
});

// Öneri ve Şikayet Kutusu
document.querySelectorAll("#feedback-categories .cat-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll("#feedback-categories .cat-pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    selectedCategory = pill.dataset.cat;
  });
});

document.getElementById("fb-send-btn").addEventListener("click", async () => {
  const sender = document.getElementById("fb-sender").value.trim();
  const message = document.getElementById("fb-message").value.trim();
  if (!sender || !message) {
    showToast("Lütfen gönderen adı ve mesajı yazın.");
    return;
  }

  const btn = document.getElementById("fb-send-btn");
  btn.disabled = true;
  btn.textContent = "Gönderiliyor...";

  const { error } = await sb.from("oneriler").insert({
    kategori: selectedCategory,
    gonderen_adi: sender,
    mesaj: message,
    ogretmen_email: currentUser?.email || null
  });

  btn.disabled = false;
  btn.textContent = "Gönder";

  if (error) {
    showToast("Gönderilirken hata oluştu.");
    return;
  }

  document.getElementById("fb-message").value = "";
  showToast("Mesajınız geliştiricilere iletildi!");
});

// Sınıf filtre butonları (Öğrenci Listesi)
function renderClassChips() {
  const box = document.getElementById("class-chips");
  const classes = Array.from(new Set(allStudents.map((s) => s.sinif))).sort(sortClassNames);
  const options = ["Tümü", ...classes];

  box.innerHTML = options.map((cls) =>
    `<button type="button" class="class-chip ${selectedClass === cls ? "active" : ""}" data-cls="${cls}">${cls}</button>`
  ).join("");

  box.querySelectorAll("[data-cls]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedClass = btn.dataset.cls;
      renderClassChips();
      renderStudentList(document.getElementById("list-search").value);
    });
  });
}

function buildStudentRow(s) {
  const cnt = violationCounts[s.id] || 0;
  const badge = cnt > 0
    ? `<span class="badge-count">${cnt} ihlal</span>`
    : `<span class="badge-count badge-clean">Temiz</span>`;
  return `
    <button type="button" class="result-item" data-open="${s.id}">
      <div>
        <div class="result-name">${s.ad_soyad}</div>
        <div class="result-meta">${s.sinif} • Okul No: ${s.okul_no || "-"}</div>
      </div>
      ${badge}
    </button>
  `;
}

// Öğrenci Listesi ekranı (sınıf sınıf gruplanmış)
function renderStudentList(filterText = "") {
  const q = normalizeTR(filterText);
  const filtered = allStudents.filter((s) => {
    const classOk = selectedClass === "Tümü" || s.sinif === selectedClass;
    const textOk = !q || normalizeTR(`${s.ad_soyad} ${s.sinif} ${s.okul_no || ""}`).includes(q);
    return classOk && textOk;
  });

  document.getElementById("students-count").textContent = `Toplam ${filtered.length} öğrenci`;
  const box = document.getElementById("students-list-container");

  if (!filtered.length) {
    box.innerHTML = `<div class="result-item"><span class="result-meta">Bu filtreye uygun öğrenci bulunamadı.</span></div>`;
    return;
  }

  const groups = {};
  filtered.forEach((s) => {
    if (!groups[s.sinif]) groups[s.sinif] = [];
    groups[s.sinif].push(s);
  });

  const sortedClasses = Object.keys(groups).sort(sortClassNames);
  box.innerHTML = sortedClasses.map((cls) => {
    const list = groups[cls];
    const header = selectedClass === "Tümü"
      ? `<div class="class-group-header"><span>${cls}</span><span>${list.length} öğrenci</span></div>`
      : "";
    return header + list.map(buildStudentRow).join("");
  }).join("");

  box.querySelectorAll("[data-open]").forEach((btn) => {
    btn.addEventListener("click", () => {
      showScreen("check");
      selectStudent(btn.dataset.open);
    });
  });
}

document.getElementById("list-search").addEventListener("input", (e) => {
  renderStudentList(e.target.value);
});

// Oturum kontrolü ve açılış ekranı
(async function init() {
  const start = Date.now();
  try {
    const { data } = await sb.auth.getSession();
    if (data && data.session && data.session.user) {
      await onSignedIn(data.session.user);
    }
  } finally {
    const elapsed = Date.now() - start;
    const wait = Math.max(0, 1100 - elapsed);
    setTimeout(hideSplash, wait);
  }
})();
