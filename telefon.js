let phoneCounts = {};
let selectedPhoneStudent = null;
let selectedPhoneType = "Derste kullanım";
let hasPhoneViolationToday = false;
let todayPhoneViolationId = null;

async function loadPhoneCounts() {
  if (!navigator.onLine) return;
  const { data, error } = await sb.from("telefon_ihlalleri").select("ogrenci_id");
  if (error || !data) return;
  phoneCounts = {};
  data.forEach((row) => {
    phoneCounts[row.ogrenci_id] = (phoneCounts[row.ogrenci_id] || 0) + 1;
  });
}

// Ana ekrandaki Telefon Kontrolü kartı
const openPhoneBtn = document.getElementById("open-phone-btn");
if (openPhoneBtn) {
  openPhoneBtn.addEventListener("click", async () => {
    showScreen("phone");
    document.getElementById("phone-auto-date-text").textContent = formatDateTR(getTodayISO());
    await loadPhoneCounts();
  });
}

// Geri butonu (Telefon ekranından ana ekrana)
const phoneBackBtn = document.getElementById("phone-back-btn");
if (phoneBackBtn) {
  phoneBackBtn.addEventListener("click", () => showScreen("home"));
}

// Okul logosu
const phoneLogoSlot = document.querySelector("#screen-phone .logo-slot");
if (phoneLogoSlot && !phoneLogoSlot.children.length) {
  const tpl = document.getElementById("school-logo-tpl");
  if (tpl) phoneLogoSlot.appendChild(tpl.content.cloneNode(true));
}

// Arama
const phoneSearch = document.getElementById("phone-search");
const phoneClear = document.getElementById("phone-clear");
const phoneResults = document.getElementById("phone-results");
const phoneDetail = document.getElementById("phone-student-detail");

phoneSearch.addEventListener("input", () => {
  const q = normalizeTR(phoneSearch.value);
  phoneClear.classList.toggle("hidden", !q);
  phoneDetail.classList.add("hidden");

  if (!q) {
    phoneResults.innerHTML = "";
    return;
  }

  const matches = allStudents.filter((s) =>
    normalizeTR(`${s.ad_soyad} ${s.sinif} ${s.okul_no || ""}`).includes(q)
  ).slice(0, 12);

  if (!matches.length) {
    phoneResults.innerHTML = `<div class="result-item"><span class="result-meta">Öğrenci bulunamadı.</span></div>`;
    return;
  }

  phoneResults.innerHTML = matches.map((s) => {
    const cnt = phoneCounts[s.id] || 0;
    const badge = cnt > 0
      ? `<span class="badge-count">${cnt} kayıt</span>`
      : `<span class="badge-count badge-clean">Temiz</span>`;
    return `
      <button type="button" class="result-item" data-psid="${s.id}">
        <div>
          <div class="result-name">${s.ad_soyad}</div>
          <div class="result-meta">${s.sinif} • Okul No: ${s.okul_no || "-"}</div>
        </div>
        ${badge}
      </button>
    `;
  }).join("");

  phoneResults.querySelectorAll("[data-psid]").forEach((btn) => {
    btn.addEventListener("click", () => selectPhoneStudent(btn.dataset.psid));
  });
});

phoneClear.addEventListener("click", () => {
  phoneSearch.value = "";
  phoneClear.classList.add("hidden");
  phoneResults.innerHTML = "";
  phoneDetail.classList.add("hidden");
  phoneSearch.focus();
});

async function selectPhoneStudent(id) {
  selectedPhoneStudent = allStudents.find((s) => s.id === id);
  if (!selectedPhoneStudent) return;

  phoneSearch.value = selectedPhoneStudent.ad_soyad;
  phoneClear.classList.remove("hidden");
  phoneResults.innerHTML = "";
  phoneDetail.classList.remove("hidden");

  document.getElementById("phone-detail-name").textContent = selectedPhoneStudent.ad_soyad;
  document.getElementById("phone-detail-meta").textContent = `${selectedPhoneStudent.sinif} • Okul No: ${selectedPhoneStudent.okul_no || "-"}`;

  const alertBox = document.getElementById("phone-detail-alert");
  const lockBox = document.getElementById("phone-today-lock");
  const historyBox = document.getElementById("phone-detail-history");
  const saveBtn = document.getElementById("save-phone-btn");

  lockBox.classList.add("hidden");
  historyBox.innerHTML = "";
  hasPhoneViolationToday = false;
  todayPhoneViolationId = null;

  if (!navigator.onLine) {
    alertBox.className = "alert-box";
    alertBox.textContent = "Kayıtları görmek için internet bağlantısı gerekli.";
    saveBtn.disabled = true;
    saveBtn.textContent = "Kaydetmek için internet gerekli";
    return;
  }

  alertBox.textContent = "Geçmiş telefon kayıtları kontrol ediliyor...";
  saveBtn.disabled = true;
  saveBtn.textContent = "Kontrol ediliyor...";

  const { data, error } = await sb
    .from("telefon_ihlalleri")
    .select("*")
    .eq("ogrenci_id", selectedPhoneStudent.id)
    .order("tarih", { ascending: false });

  if (error) {
    alertBox.textContent = "Kayıtlar alınamadı.";
    saveBtn.disabled = false;
    saveBtn.textContent = "Telefon Kullanımı Kaydet";
    return;
  }

  const today = getTodayISO();
  const todayRow = data.find((r) => r.tarih && r.tarih.split("T")[0] === today);
  hasPhoneViolationToday = !!todayRow;
  todayPhoneViolationId = todayRow ? todayRow.id : null;
  phoneCounts[selectedPhoneStudent.id] = data.length;

  if (hasPhoneViolationToday) {
    lockBox.classList.remove("hidden");
    saveBtn.disabled = true;
    saveBtn.textContent = "Bugün Zaten Kaydedildi";
  } else {
    saveBtn.disabled = false;
    saveBtn.textContent = "Telefon Kullanımı Kaydet";
  }

  if (!data.length) {
    alertBox.className = "alert-box clean";
    alertBox.textContent = "Geçmiş Telefon Kaydı: Yok";
    historyBox.innerHTML = "";
  } else {
    alertBox.className = "alert-box";
    alertBox.textContent = `📱 Geçmiş Telefon Kaydı: ${data.length} kez (${formatDateTR(data[0].tarih)})`;
    historyBox.innerHTML = data.map((row) =>
      `<div>• ${formatDateTR(row.tarih)} — ${row.ihlal_turu || "Derste kullanım"}${row.aciklama ? " (" + row.aciklama + ")" : ""}</div>`
    ).join("");
  }
}

// Tür seçimi
document.querySelectorAll("#phone-chips .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll("#phone-chips .chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    selectedPhoneType = chip.dataset.ptype;
  });
});

// Kaydet
document.getElementById("save-phone-btn").addEventListener("click", async () => {
  if (!selectedPhoneStudent) return;
  if (!navigator.onLine) {
    showToast("Kaydetmek için internet bağlantısı gerekli.");
    return;
  }
  if (hasPhoneViolationToday) {
    showToast("Bu öğrenciye bugün zaten telefon kaydı girildi.");
    return;
  }

  const btn = document.getElementById("save-phone-btn");
  btn.disabled = true;
  btn.textContent = "Kaydediliyor...";

  const note = document.getElementById("phone-note").value.trim();
  const { error } = await sb.from("telefon_ihlalleri").insert({
    ogrenci_id: selectedPhoneStudent.id,
    tarih: getTodayISO(),
    ihlal_turu: selectedPhoneType,
    aciklama: note || null,
    ogretmen_email: currentUser?.email || null
  });

  if (error) {
    if (error.code === "23505" || (error.message && error.message.toLowerCase().includes("duplicate"))) {
      showToast("Bu öğrenciye bugün zaten telefon kaydı girildi.");
      await selectPhoneStudent(selectedPhoneStudent.id);
      return;
    }
    btn.disabled = false;
    btn.textContent = "Telefon Kullanımı Kaydet";
    showToast("Kayıt sırasında hata oluştu!");
    return;
  }

  document.getElementById("phone-note").value = "";
  showToast("Telefon kaydı eklendi!");
  await selectPhoneStudent(selectedPhoneStudent.id);
});

// Bugünkü kaydı geri al
document.getElementById("phone-undo-btn").addEventListener("click", async () => {
  if (!selectedPhoneStudent || !todayPhoneViolationId) return;
  if (!navigator.onLine) {
    showToast("Silmek için internet bağlantısı gerekli.");
    return;
  }
  const btn = document.getElementById("phone-undo-btn");
  btn.disabled = true;
  btn.textContent = "Siliniyor...";

  const { error } = await sb.from("telefon_ihlalleri").delete().eq("id", todayPhoneViolationId);
  btn.disabled = false;
  btn.textContent = "↩ Bugünkü Kaydı Geri Al (Sil)";

  if (error) {
    showToast("Kayıt silinemedi. Lütfen tekrar deneyin.");
    return;
  }

  showToast("Bugünkü telefon kaydı geri alındı!");
  await selectPhoneStudent(selectedPhoneStudent.id);
});
