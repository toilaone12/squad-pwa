const DB_NAME = "squad_manager_db";
const DB_VERSION = 3; // Tăng version để áp dụng schema thanh_vien gọn (id, ten_thanh_vien, chuc_vu)
const STORES = [
  "thanh_vien",
  "cap_tham_gia_lam_viec",
  "cong_viec",
  "phan_viec",
  "thoi_gian_truc",
  "cap_truc_gac",
  "phan_truc_gac",
  "thoi_gian_nghi",
  "cap_truc_le",
  "phan_nghi_le",
  "meta"
];

const DEFAULT_MEMBERS = [
  { ten_thanh_vien: "Hoàng Văn Toản", chuc_vu: "Tiểu đội trưởng" },
  { ten_thanh_vien: "Nguyễn Vũ Duy", chuc_vu: "Tiểu đội phó" },
  { ten_thanh_vien: "Quách Văn An", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Phạm Văn Cường", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Phạm Văn Tùng", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Nguyễn Đức Duy", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Phan Thanh Tình", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Võ Huệ Phước", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Nghiêm Văn Minh", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Lê Tất Thịnh", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Kiều Đặng Bảo Sơn", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Bùi Minh Quang", chuc_vu: "Học viên" }
];

let db;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      STORES.forEach((name) => {
        if (d.objectStoreNames.contains(name)) {
          d.deleteObjectStore(name);
        }
        d.createObjectStore(name, { keyPath: "id", autoIncrement: true });
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const txStore = (store, mode = "readonly") =>
  db.transaction(store, mode).objectStore(store);

const getAll = (store) =>
  new Promise((res, rej) => {
    const r = txStore(store).getAll();
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

const putItem = (store, item) =>
  new Promise((res, rej) => {
    const r = txStore(store, "readwrite").put(item);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

const clearStore = (store) =>
  new Promise((res, rej) => {
    const r = txStore(store, "readwrite").clear();
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });

const deleteItem = (store, id) =>
  new Promise((res, rej) => {
    const r = txStore(store, "readwrite").delete(id);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });

async function seedDefaultPairFromMembers(members) {
  const pairs = await getAll("cap_tham_gia_lam_viec");
  if (pairs.length > 0) return;

  const row = { ten_nhom: "Tiểu đội mặc định (tối đa 12)" };
  for (let i = 1; i <= 12; i++) {
    row[`id_tv${i}`] = members[i - 1]?.id ?? null;
  }
  await putItem("cap_tham_gia_lam_viec", row);
}

async function seedIfEmpty() {
  let members = await getAll("thanh_vien");
  if (members.length === 0) {
    for (const m of DEFAULT_MEMBERS) {
      await putItem("thanh_vien", {
        ten_thanh_vien: m.ten_thanh_vien,
        chuc_vu: m.chuc_vu
      });
    }
    members = await getAll("thanh_vien");
  }

  await seedDefaultPairFromMembers(members);

  const tasks = await getAll("cong_viec");
  if (tasks.length === 0) {
    await putItem("cong_viec", {
      id_ctgcv: 1,
      chi_tiet: "Công việc tiểu đội hằng ngày"
    });
  }

  const meta = await getAll("meta");
  if (!meta.find((m) => m.id === "cursor")) {
    await putItem("meta", { id: "cursor", index: 0 });
  }
}

// --- Tiện ích giao diện ---
const $ = (id) => document.getElementById(id);

const ICONS = {
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>'
};

let toastTimer;
function toast(message, type = "ok") {
  const el = $("toast");
  el.textContent = message;
  el.dataset.type = type;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), type === "error" ? 5000 : 3200);
}

function askConfirm(title, text, okLabel) {
  const dlg = $("confirm");
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("confirm-ok").textContent = okLabel;
  dlg.returnValue = "";
  dlg.showModal();
  return new Promise((res) => {
    dlg.addEventListener("close", () => res(dlg.returnValue === "ok"), { once: true });
  });
}

// Tên gọi ngắn: lấy chữ cuối, nếu trùng thì thêm chữ cái đầu của tên đệm (V.Duy, Đ.Duy)
function shortNames(members) {
  const parts = members.map((m) => String(m.ten_thanh_vien || "?").trim().split(/\s+/));
  const count = {};
  parts.forEach((p) => { const k = p.at(-1); count[k] = (count[k] || 0) + 1; });
  return Object.fromEntries(members.map((m, i) => {
    const p = parts[i];
    const last = p.at(-1);
    return [m.id, count[last] > 1 && p.length > 1 ? `${p.at(-2)[0]}.${last}` : last];
  }));
}

// --- Tabs ---
document.querySelectorAll(".tab").forEach((btn, i) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-pressed", String(b === btn));
    });
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    document.querySelector(".tabs").style.setProperty("--tab", i);
    $(`tab-${btn.dataset.tab}`).classList.add("active");
    window.scrollTo({ top: 0 });
    refreshAll();
  });
});

// --- Giao diện sáng / tối ---
$("btn-theme").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch {}
});

// --- Backup / Restore JSON ---
$("btn-export").addEventListener("click", async () => {
  const payload = {
    schema: "tieu_doi_v2",
    exported_at: new Date().toISOString(),
    stores: {}
  };
  for (const s of STORES) payload.stores[s] = await getAll(s);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tieu-doi-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("Đã xuất file sao lưu.");
});

$("file-import").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data?.stores || typeof data.stores !== "object") {
      throw new Error("File JSON không hợp lệ");
    }
    for (const s of STORES) {
      if (!Array.isArray(data.stores[s])) continue;
      await clearStore(s);
      for (const row of data.stores[s]) {
        if (s === "thanh_vien") {
          await putItem(s, {
            ...(row.id ? { id: Number(row.id) } : {}),
            ten_thanh_vien: row.ten_thanh_vien ?? row.ho_ten ?? "",
            chuc_vu: row.chuc_vu ?? "Học viên"
          });
        } else {
          await putItem(s, row);
        }
      }
    }
    resetDraft();
    await refreshAll();
    toast("Đã khôi phục dữ liệu.");
  } catch (err) {
    toast(`Không nhập được file: ${err.message}`, "error");
  } finally {
    e.target.value = "";
  }
});

// --- Form Thành viên (chỉ id, ten_thanh_vien, chuc_vu) ---
const mForm = $("member-form");
const mNameInput = $("m-name");
const mRoleInput = $("m-role");
const mIdInput = $("m-id");

mForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const idVal = mIdInput.value;
  const record = {
    ten_thanh_vien: mNameInput.value.trim(),
    chuc_vu: mRoleInput.value.trim()
  };
  if (idVal) record.id = Number(idVal);
  const id = await putItem("thanh_vien", record);
  if (!idVal) await addToDefaultGroup(id);
  resetMemberForm();
  await refreshAll();
  toast(idVal ? "Đã cập nhật thành viên." : `Đã thêm ${record.ten_thanh_vien}.`);
});

// Người mới vào chỗ trống đầu tiên của nhóm mặc định, nếu không sẽ không bao giờ tới lượt
async function addToDefaultGroup(id) {
  const [pairs, members] = await Promise.all([getAll("cap_tham_gia_lam_viec"), getAll("thanh_vien")]);
  const group = pairs[0];
  if (!group) return;
  const alive = new Set(members.map((m) => m.id));
  for (let i = 1; i <= 12; i++) {
    if (!alive.has(Number(group[`id_tv${i}`]))) {
      group[`id_tv${i}`] = id;
      await putItem("cap_tham_gia_lam_viec", group);
      return;
    }
  }
}

function resetMemberForm() {
  mForm.reset();
  mIdInput.value = "";
  $("m-title").textContent = "Thêm thành viên";
  $("m-cancel").hidden = true;
}

$("m-cancel").onclick = resetMemberForm;

async function renderMembers() {
   const [list, works, guards, holidays] = await Promise.all(["thanh_vien", "phan_viec", "phan_truc_gac", "phan_nghi_le"].map(getAll));
  list.sort((a, b) => a.id - b.id);
  const short = shortNames(list);
    // Đếm theo người thực sự làm, nên người thay được tính, người báo bận thì không
  const tally = (ids) => ids.reduce((c, id) => ({ ...c, [id]: (c[id] || 0) + 1 }), {});
  const work = tally(works.map((r) => r.id_tv));
  const guardCount = tally(guards.flatMap((r) => [r.id_tv1, r.id_tv2]));
  const holidayCount = tally(holidays.flatMap((r) => r.thanh_vien));
  $("member-count").textContent = `${list.length} người`;
  $("member-list").innerHTML = list.map((m, i) => `
    <div class="card" style="--i:${i}">
      <span class="avatar">${escapeHtml(short[m.id])}</span>
      <div class="card-body">
        <strong>${escapeHtml(m.ten_thanh_vien)}</strong>
            <div class="meta">${escapeHtml(m.chuc_vu)}</div>
        <div>Đã làm việc: ${work[m.id] || 0} lần - Đã gác: ${guardCount[m.id] || 0} lần - Đã trực lễ: ${holidayCount[m.id] || 0} lần</div>
      </div>
      <div class="actions">
        <button class="icon-btn" data-edit="${m.id}" aria-label="Sửa ${escapeHtml(m.ten_thanh_vien)}">${ICONS.edit}</button>
        <button class="icon-btn danger" data-remove="${m.id}" aria-label="Xóa ${escapeHtml(m.ten_thanh_vien)}">${ICONS.trash}</button>
      </div>
    </div>
  `).join("") || `<p class="empty">Chưa có ai. Thêm người đầu tiên ở khung phía trên.</p>`;
}

$("member-list").addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (btn?.dataset.edit) editMember(Number(btn.dataset.edit));
  if (btn?.dataset.remove) removeMember(Number(btn.dataset.remove));
});

async function editMember(id) {
  const m = (await getAll("thanh_vien")).find((x) => x.id === id);
  if (!m) return;
  mIdInput.value = m.id;
  mNameInput.value = m.ten_thanh_vien;
  mRoleInput.value = m.chuc_vu;
  $("m-title").textContent = "Sửa thành viên";
  $("m-cancel").hidden = false;
  mForm.scrollIntoView({ block: "center", behavior: "smooth" });
  mNameInput.focus({ preventScroll: true });
}

async function removeMember(id) {
  const m = (await getAll("thanh_vien")).find((x) => x.id === id);
  if (!m) return;
  const ok = await askConfirm(`Xóa ${m.ten_thanh_vien}?`, "Người này sẽ ra khỏi vòng phân việc. Lịch sử phân việc cũ vẫn được giữ.", "Xóa");
  if (!ok) return;
  await deleteItem("thanh_vien", id);
  if (Number(mIdInput.value) === id) resetMemberForm();
  await refreshAll();
  toast(`Đã xóa ${m.ten_thanh_vien}.`);
}

// --- Form Công việc ---
const tForm = $("task-form");
tForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const idVal = $("t-id").value;
  const record = {
    id_ctgcv: Number($("t-pair").value),
    chi_tiet: $("t-detail").value.trim()
  };
  if (idVal) record.id = Number(idVal);
  await putItem("cong_viec", record);
  resetTaskForm();
  await refreshAll();
  toast(idVal ? "Đã cập nhật công việc." : "Đã thêm công việc.");
});

function resetTaskForm() {
  tForm.reset();
  $("t-id").value = "";
  $("t-title").textContent = "Thêm công việc";
  $("t-cancel").hidden = true;
}

$("t-cancel").onclick = resetTaskForm;

async function renderTasks() {
  const [tasks, pairs] = await Promise.all([
    getAll("cong_viec"),
    getAll("cap_tham_gia_lam_viec")
  ]);
  const pairMap = Object.fromEntries(pairs.map((p) => [p.id, p]));
  const pairName = (p) => p?.ten_nhom || (p ? `Nhóm ${p.id}` : "Chưa có nhóm");

  const select = $("t-pair");
  const keep = select.value;
  select.innerHTML = pairs
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(pairName(p))}</option>`)
    .join("");
  if (pairs.some((p) => String(p.id) === keep)) select.value = keep;

  $("task-count").textContent = `${tasks.length} việc`;
  $("task-list").innerHTML = tasks.map((t, i) => `
    <div class="card" style="--i:${i}">
      <div class="card-body">
        <strong>${escapeHtml(t.chi_tiet)}</strong>
        <div class="meta">${escapeHtml(pairName(pairMap[t.id_ctgcv]))}</div>
      </div>
      <div class="actions">
        <button class="icon-btn" data-edit="${escapeHtml(t.id)}" aria-label="Sửa ${escapeHtml(t.chi_tiet)}">${ICONS.edit}</button>
        <button class="icon-btn danger" data-remove="${escapeHtml(t.id)}" aria-label="Xóa ${escapeHtml(t.chi_tiet)}">${ICONS.trash}</button>
      </div>
    </div>
  `).join("") || `<p class="empty">Chưa có việc nào. Thêm một việc để bắt đầu phân công.</p>`;
}

$("task-list").addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (btn?.dataset.edit) editTask(Number(btn.dataset.edit));
  if (btn?.dataset.remove) removeTask(Number(btn.dataset.remove));
});

async function editTask(id) {
  const t = (await getAll("cong_viec")).find((x) => x.id === id);
  if (!t) return;
  $("t-id").value = t.id;
  $("t-pair").value = t.id_ctgcv;
  $("t-detail").value = t.chi_tiet;
  $("t-title").textContent = "Sửa công việc";
  $("t-cancel").hidden = false;
  tForm.scrollIntoView({ block: "center", behavior: "smooth" });
  $("t-detail").focus({ preventScroll: true });
}

async function removeTask(id) {
  const t = (await getAll("cong_viec")).find((x) => x.id === id);
  if (!t) return;
  const ok = await askConfirm(`Xóa việc “${t.chi_tiet}”?`, "Các lần đã phân việc này vẫn còn trong lịch sử, nhưng sẽ không còn tên việc.", "Xóa");
  if (!ok) return;
  await deleteItem("cong_viec", id);
  if (Number($("t-id").value) === id) resetTaskForm();
  await refreshAll();
  toast("Đã xóa công việc.");
}

/* --- Phân việc xoay vòng ---
 * Mỗi người có một số đếm "đã qua bao nhiêu lượt". Ai ít lượt nhất, đứng trước trong
 * danh sách, thì tới lượt trước. Nhờ vậy:
 *   - Không ai bị bận: chạy lần lượt 1, 2, 3... rồi quay vòng như trước.
 *   - Người làm thay được cộng một lượt, nên tới lượt mình thì bị bỏ qua đúng một lần.
 *   - Người bận chưa được cộng lượt, nên đứng đầu hàng ở lần phân sau (làm bù).
 *     Nếu chọn miễn lượt thì người bận cũng được cộng, không phải làm bù.
 * Lưu ở store "meta", bản ghi id = "luot": { dem: {id: số lượt}, no: [id còn nợ], truoc }.
 */
function extractPairMemberIds(pair, members) {
  const sortedIds = [...members].sort((a, b) => a.id - b.id).map((m) => m.id);
  if (!pair) return sortedIds;

  const validSet = new Set(sortedIds);
  const picked = [];
  for (let i = 1; i <= 12; i++) {
    const val = Number(pair[`id_tv${i}`]);
    if (val && validSet.has(val) && !picked.includes(val)) {
      picked.push(val);
    }
  }
  return picked.length ? picked : sortedIds;
}

function poolFor(task, pairs, members, usePair) {
  const sorted = [...members].sort((a, b) => a.id - b.id).map((m) => m.id);
  if (!usePair) return sorted;
  return extractPairMemberIds(pairs.find((p) => p.id === task?.id_ctgcv), members);
}

// Đọc số lượt. Dữ liệu cũ chỉ có con trỏ "cursor" thì đổi sang: ai đứng trước con trỏ coi như đã làm.
function loadTurns(metaList, members, pairs) {
  const saved = metaList.find((m) => m.id === "luot");
  const ids = members.map((m) => m.id);
  const dem = {};
  if (saved) {
    const known = ids.filter((id) => Number.isFinite(saved.dem?.[id]));
    const min = known.length ? Math.min(...known.map((id) => saved.dem[id])) : 0;
    ids.forEach((id) => { dem[id] = known.includes(id) ? saved.dem[id] : min; });
  } else {
    const pool = extractPairMemberIds(pairs[0], members);
    const index = (metaList.find((m) => m.id === "cursor")?.index ?? 0) % Math.max(1, pool.length);
    ids.forEach((id) => { dem[id] = 0; });
    pool.slice(0, index).forEach((id) => { dem[id] = 1; });
  }
  return { dem, no: (saved?.no || []).filter((id) => ids.includes(id)), truoc: saved?.truoc || null };
}

// Vòng hiện tại = số lượt ít nhất, không tính người đang nợ
function currentRound(pool, turns) {
  const normal = pool.filter((id) => !turns.no.includes(id));
  return Math.min(...(normal.length ? normal : pool).map((id) => turns.dem[id]));
}

function queueOrder(pool, turns) {
  return pool
    .map((id, i) => ({ id, i }))
    .sort((a, b) => turns.dem[a.id] - turns.dem[b.id] || a.i - b.i)
    .map((x) => x.id);
}

// Tính ai làm lần này. busy: Set người bận; chosen: Map(người bận -> người thay tự chọn)
function planAssignment(pool, turns, need, busy, chosen) {
  const order = queueOrder(pool, turns);
  const due = order.slice(0, need);
  const taken = new Set(due);
  const free = (id) => order.includes(id) && !busy.has(id) && !taken.has(id);

  const manual = new Map();
  for (const id of due) {
    const sub = chosen.get(id);
    if (busy.has(id) && sub && free(sub)) {
      manual.set(id, sub);
      taken.add(sub);
    }
  }
  const rows = due.map((id) => {
    if (!busy.has(id)) return { due: id, worker: id };
    let worker = manual.get(id);
    if (!worker) {
      worker = order.find(free) ?? null;
      if (worker) taken.add(worker);
    }
    return { due: id, worker };
  });
  return { rows, spare: order.filter(free), order };
}

function applyTurns(pool, turns, rows, makeUp) {
  const round = currentRound(pool, turns);
  const dem = { ...turns.dem };
  const no = new Set(turns.no);
  for (const r of rows) {
    dem[r.worker] += 1;
    if (r.worker === r.due) continue;
    if (makeUp) no.add(r.due);
    else dem[r.due] = Math.max(dem[r.due], round) + 1;
  }
  // Làm bù xong và đuổi kịp vòng, hoặc được miễn, thì hết nợ
  const worked = new Set(rows.map((r) => r.worker));
  const left = [...no].filter((id) => dem[id] < round || (dem[id] === round && !worked.has(id)));
  return { dem, no: left };
}

const draft = { busy: new Set(), chosen: new Map(), makeUp: true };
function resetDraft() {
  draft.busy.clear();
  draft.chosen.clear();
  draft.makeUp = true;
}

let view = null; // dữ liệu đang hiển thị ở tab Phân việc
let spin = 0;
let saving = false;

const needCount = () => Math.max(1, Math.floor(Number($("a-count").value)) || 1);

const aForm = $("assign-form");
aForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (saving) return;
  if (!view?.task || view.plan.rows.some((r) => !r.worker)) return;
  saving = true;
  try {
    const { task, pool, turns, plan } = view;
    const next = applyTurns(pool, turns, plan.rows, draft.makeUp);
    const stamp = new Date().toISOString();
    await saveTogether(["phan_viec", "meta"], (tx) => {
      for (const r of plan.rows) {
        const row = {
          id_cv: task.id,
          id_tv: r.worker,
          tong_thanh_vien: plan.rows.length,
          created_at: stamp
        };
        if (r.worker !== r.due) row.thay_cho = r.due;
        tx.objectStore("phan_viec").put(row);
      }
      tx.objectStore("meta").put({
        id: "luot",
        ...next,
        truoc: { created_at: stamp, dem: turns.dem, no: turns.no }
      });
    });
    resetDraft();
    await refreshAll();
    toast(`Đã phân ${plan.rows.length} người cho “${task.chi_tiet}”.`);
  } catch (err) {
    toast(`Chưa lưu được: ${err.message}`, "error");
  } finally {
    saving = false;
  }
});

// Ghi nhiều store trong một giao dịch: hoặc lưu hết, hoặc không lưu gì
function saveTogether(stores, work) {
  return new Promise((res, rej) => {
    const tx = db.transaction(stores, "readwrite");
    tx.oncomplete = () => res();
    tx.onerror = tx.onabort = () => rej(tx.error || new Error("Lỗi lưu dữ liệu"));
    work(tx);
  });
}

async function undoLast() {
  if (saving) return;
  const back = view?.turns.truoc;
  if (!back) return;
  const ok = await askConfirm("Hoàn tác lần phân vừa rồi?", "Lần phân này bị xóa khỏi lịch sử và lượt của mọi người trở lại như trước.", "Hoàn tác");
  if (!ok) return;
  const rows = (await getAll("phan_viec")).filter((a) => a.created_at === back.created_at);
  await saveTogether(["phan_viec", "meta"], (tx) => {
    rows.forEach((r) => tx.objectStore("phan_viec").delete(r.id));
    tx.objectStore("meta").put({ id: "luot", dem: back.dem, no: back.no, truoc: null });
  });
  resetDraft();
  await refreshAll();
  toast("Đã hoàn tác.");
}

function toggleBusy(id) {
  if (draft.busy.has(id)) {
    draft.busy.delete(id);
    draft.chosen.delete(id);
  } else {
    draft.busy.add(id);
  }
  renderPlan();
}

$("dial").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) toggleBusy(Number(chip.dataset.id));
});
$("plan-list").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-busy]");
  if (btn) toggleBusy(Number(btn.dataset.busy));
});
$("plan-list").addEventListener("change", (e) => {
  if (!e.target.dataset.sub) return;
  draft.chosen.set(Number(e.target.dataset.sub), Number(e.target.value));
  renderPlan();
});
$("a-makeup").addEventListener("change", (e) => { draft.makeUp = e.target.checked; });
$("a-count").addEventListener("input", () => renderPlan());
$("a-count").addEventListener("change", () => {
  $("a-count").value = needCount();
  try { localStorage.setItem("so_nguoi", needCount()); } catch {}
});
$("a-task").addEventListener("change", () => renderAssignments());
$("a-use-pair").addEventListener("change", () => renderAssignments());
document.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => {
  const max = view?.pool.length || 1;
  $("a-count").value = Math.min(max, Math.max(1, needCount() + Number(b.dataset.step)));
  $("a-count").dispatchEvent(new Event("change"));
  renderPlan();
}));
$("assign-list").addEventListener("click", (e) => {
  if (e.target.closest("[data-undo]")) undoLast();
});

async function renderAssignments() {
  const [assigns, tasks, members, pairs, metaList] = await Promise.all([
    getAll("phan_viec"),
    getAll("cong_viec"),
    getAll("thanh_vien"),
    getAll("cap_tham_gia_lam_viec"),
    getAll("meta")
  ]);

  const select = $("a-task");
  const keep = select.value;
  select.innerHTML = tasks
    .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.chi_tiet)}</option>`)
    .join("");
  if (tasks.some((t) => String(t.id) === keep)) select.value = keep;

  const task = tasks.find((t) => String(t.id) === select.value);
  view = {
    task,
    names: Object.fromEntries(members.map((m) => [m.id, m.ten_thanh_vien])),
    short: shortNames(members),
    pool: poolFor(task, pairs, members, $("a-use-pair").checked),
    turns: loadTurns(metaList, members, pairs)
  };
  for (const id of [...draft.busy]) if (!view.names[id]) draft.busy.delete(id);

  renderPlan();
  renderHistory(assigns, tasks);
}

function renderPlan() {
  if (!view) return;
  const { pool, turns, names, short, task } = view;
  const need = needCount();
  const plan = view.plan = planAssignment(pool, turns, need, draft.busy, draft.chosen);
  const name = (id) => escapeHtml(names[id]);

  renderDial(plan);

  $("plan-list").innerHTML = plan.rows.map((r, i) => {
    const swapped = r.worker !== r.due;
    if (!swapped) {
      return `
        <li class="plan-row" style="--i:${i}">
          <span class="avatar">${escapeHtml(short[r.due])}</span>
          <strong class="card-body">${name(r.due)}</strong>
          <button type="button" class="busy-btn" data-busy="${r.due}">Báo bận</button>
        </li>`;
    }
    const options = [r.worker, ...plan.spare].filter(Boolean)
      .sort((a, b) => plan.order.indexOf(a) - plan.order.indexOf(b))
      .map((id) => `<option value="${id}" ${id === r.worker ? "selected" : ""}>${name(id)}</option>`)
      .join("");
    return `
      <li class="plan-row swapped" style="--i:${i}">
        <span class="avatar">${r.worker ? escapeHtml(short[r.worker]) : "?"}</span>
        <div class="card-body">
          <div class="meta"><s>${name(r.due)}</s> bận, người thay:</div>
          ${r.worker
            ? `<select data-sub="${r.due}" aria-label="Người thay ${name(r.due)}">${options}</select>`
            : `<strong class="warn">Hết người rảnh</strong>`}
        </div>
        <button type="button" class="busy-btn on" data-busy="${r.due}">Hết bận</button>
      </li>`;
  }).join("");

  const anySwap = plan.rows.some((r) => r.worker !== r.due);
  $("makeup-row").hidden = !anySwap;
  $("a-makeup").checked = draft.makeUp;

  let problem = "";
  if (!pool.length) problem = "Chưa có thành viên nào. Thêm người ở mục Thành viên.";
  else if (!task) problem = "Chưa có công việc nào. Thêm việc ở mục Công việc.";
  else if (need > pool.length) problem = `Cần ${need} người nhưng danh sách chỉ có ${pool.length}.`;
  else if (plan.rows.some((r) => !r.worker)) problem = "Không đủ người rảnh. Giảm số người hoặc bỏ bớt người bận.";
  $("plan-problem").textContent = problem;
  $("a-submit").disabled = Boolean(problem);
}

function renderDial(plan) {
  const { pool, turns, names, short } = view;
  const dial = $("dial");
  const n = pool.length;
  if (!n) {
    dial.innerHTML = "";
    $("dial-round").textContent = "Chưa có ai";
    $("dial-left").textContent = "";
    return;
  }

  // Giữ nguyên phần tử khi danh sách không đổi để chuyển động mượt
  const key = pool.join();
  if (dial.dataset.key !== key) {
    dial.dataset.key = key;
    dial.style.setProperty("--size", `${Math.min(17, (214 / n))}cqi`);
    dial.innerHTML = pool.map((id, i) =>
      `<button type="button" class="chip" data-id="${id}" style="--a:${(360 / n) * i}deg"><span></span></button>`
    ).join("");
  }

  const round = currentRound(pool, turns);
  const workers = new Map(plan.rows.map((r) => [r.worker, r.due]));
  const words = {
    busy: "đang bận", sub: "làm thay lần này", now: "làm lần này",
    done: "đã xong lượt", owe: "còn nợ lượt", wait: "chờ tới lượt"
  };
  dial.querySelectorAll(".chip").forEach((chip) => {
    const id = Number(chip.dataset.id);
    let state = "wait";
    if (draft.busy.has(id)) state = "busy";
    else if (workers.has(id)) state = workers.get(id) === id ? "now" : "sub";
    else if (turns.no.includes(id)) state = "owe";
    else if (turns.dem[id] > round) state = "done";
    chip.dataset.state = state;
    chip.firstElementChild.textContent = short[id];
    chip.setAttribute("aria-label", `${names[id]}, ${words[state]}. Bấm để ${state === "busy" ? "bỏ báo bận" : "báo bận"}`);
    chip.setAttribute("aria-pressed", String(state === "busy"));
  });

  // Xoay để người tới lượt đầu tiên nằm trên đỉnh, luôn quay theo một chiều
  const target = (360 - (360 / n) * pool.indexOf(plan.order[0])) % 360;
  const current = ((spin % 360) + 360) % 360;
  spin -= (current - target + 360) % 360;
  dial.style.setProperty("--spin", `${spin}deg`);

  $("dial-round").textContent = `Vòng ${round + 1}`;
  $("dial-left").textContent = `còn ${pool.filter((id) => turns.dem[id] <= round).length} người`;
}

function renderHistory(assigns, tasks) {
  const { names, turns } = view;
  const taskMap = Object.fromEntries(tasks.map((t) => [t.id, t]));
  const name = (id) => escapeHtml(names[id] || "Người đã xóa");
  const grouped = new Map();
  for (const a of assigns) {
    const key = `${a.created_at || ""}__${a.id_cv}__${a.tong_thanh_vien}`;
    if (!grouped.has(key)) grouped.set(key, { ...a, people: [] });
    grouped.get(key).people.push(a);
  }

  $("assign-list").innerHTML = [...grouped.values()].reverse().map((g, i) => {
    const when = g.created_at ? new Date(g.created_at) : null;
    const time = when && !isNaN(when)
      ? when.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })
      : "Không rõ thời gian";
    const people = g.people.map((p) =>
      `<li class="${p.thay_cho ? "swapped" : ""}">${name(p.id_tv)}${p.thay_cho ? ` <small>thay ${name(p.thay_cho)}</small>` : ""}</li>`
    ).join("");
    const undo = turns.truoc && turns.truoc.created_at === g.created_at
      ? `<button type="button" class="busy-btn" data-undo>Hoàn tác</button>` : "";
    return `
      <div class="card history" style="--i:${i}">
        <div class="card-body">
          <strong>${escapeHtml(taskMap[g.id_cv]?.chi_tiet || "Việc đã xóa")}</strong>
          <div class="meta">${time} · ${g.people.length} người</div>
          <ul class="people">${people}</ul>
        </div>
        ${undo}
      </div>`;
  }).join("") || `<p class="empty">Chưa phân việc lần nào. Lần phân đầu tiên sẽ hiện ở đây.</p>`;
}

try {
  const savedCount = Number(localStorage.getItem("so_nguoi"));
  if (savedCount > 0) $("a-count").value = savedCount;
} catch {}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

/* --- Trực gác ---
 * thoi_gian_truc: { id, bat_dau, ket_thuc }      cap_truc_gac: { id, id_tv1, id_tv2 }
 * phan_truc_gac:  { id, ngay, buoc, id_ctg, id_tgt, ... }  mỗi ca của một đêm là một dòng
 * "buoc" là số ca đã lùi: lần đầu 0, mỗi lần phân sau cộng 1. Cặp thứ p gác ca thứ p + buoc.
 */
const GUARD_SLOTS = [["17:00", "20:00"], ["20:00", "22:00"], ["22:00", "00:00"], ["00:00", "02:00"], ["02:00", "04:00"], ["04:00", "06:00"]];
const GUARD_PAIRS = [
  ["Phạm Văn Tùng", "Lê Tất Thịnh"],
  ["Quách Văn An", "Phan Thanh Tình"],
  ["Kiều Đặng Bảo Sơn", "Võ Huệ Phước"],
  ["Phạm Văn Cường", "Bùi Minh Quang"],
  ["Nguyễn Đức Duy", "Nghiêm Văn Minh"],
  ["Nguyễn Vũ Duy", "Hoàng Văn Toản"]
];

let guard = null; // dữ liệu đang hiển thị ở tab Trực gác
let guardSeeding = null;

function seedGuard() {
  guardSeeding ??= (async () => {
    const [slots, pairs, members] = await Promise.all(["thoi_gian_truc", "cap_truc_gac", "thanh_vien"].map(getAll));
    const idOf = (name) => members.find((m) => m.ten_thanh_vien === name)?.id ?? null;
    await saveTogether(["thoi_gian_truc", "cap_truc_gac"], (tx) => {
      if (!slots.length) GUARD_SLOTS.forEach(([bat_dau, ket_thuc]) => tx.objectStore("thoi_gian_truc").put({ bat_dau, ket_thuc }));
      if (!pairs.length) GUARD_PAIRS.forEach(([a, b]) => tx.objectStore("cap_truc_gac").put({ id_tv1: idOf(a), id_tv2: idOf(b) }));
    });
  })().finally(() => { guardSeeding = null; });
  return guardSeeding;
}

// Đêm gác bắt đầu từ chiều, nên ca sau 0h xếp sau ca buổi tối
const slotOrder = (s) => (Number(s.bat_dau.slice(0, 2)) * 60 + Number(s.bat_dau.slice(3)) + 720) % 1440;
const slotText = (s) => `${s.bat_dau}-${s.ket_thuc === "00:00" ? "24:00" : s.ket_thuc}`.replace(/:/g, "h");
const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function planGuard(slots, pairs, step) {
  const n = pairs.length;
  return n ? slots.map((slot, i) => ({ slot, pair: pairs[(((i - step) % n) + n) % n] })) : [];
}

async function renderGuard() {
  const [slots, pairs, rows, members] = await Promise.all(["thoi_gian_truc", "cap_truc_gac", "phan_truc_gac", "thanh_vien"].map(getAll));
  slots.sort((a, b) => slotOrder(a) - slotOrder(b));
  pairs.sort((a, b) => a.id - b.id);
  members.sort((a, b) => a.id - b.id);
  const short = shortNames(members);
  const pairText = (p) => `${escapeHtml(short[p.id_tv1] || "Chưa chọn")} - ${escapeHtml(short[p.id_tv2] || "Chưa chọn")}`;

  const nights = new Map();
  rows.forEach((r) => nights.set(r.created_at, [...(nights.get(r.created_at) || []), r]));
  const last = [...nights.values()].at(-1)?.[0];
  const step = last ? last.buoc + 1 : 0;
  const plan = planGuard(slots, pairs, step);

  // Gợi ý đêm kế tiếp sau lần phân gần nhất
  if (!guard || guard.last?.id !== last?.id) {
    const next = last ? new Date(`${last.ngay}T12:00`) : new Date();
    if (last) next.setDate(next.getDate() + 1);
    $("g-date").value = localDate(next);
  }
  guard = { slots, pairs, members, plan, step, last, dates: new Set(rows.map((r) => r.ngay)) };

  const rowHtml = (slot, pair, i) => `<li class="guard-row" style="--i:${i}"><span class="guard-time">${escapeHtml(slotText(slot))}</span><strong>${pairText(pair)}</strong></li>`;
  $("guard-plan").innerHTML = plan.map((r, i) => rowHtml(r.slot, r.pair, i)).join("");
  const rest = pairs.filter((p) => !plan.some((r) => r.pair === p));
  $("guard-rest").innerHTML = rest.length ? `Nghỉ lần này: ${rest.map(pairText).join(", ")}` : "";

  $("guard-list").innerHTML = [...nights.values()].reverse().map((list, i) => `
    <div class="card history" style="--i:${i}">
      <div class="card-body">
        <strong>Đêm ${escapeHtml(list[0].ngay.split("-").reverse().join("/"))}</strong>
        <ul>${list.map((r, k) => rowHtml(r, r, k)).join("")}</ul>
      </div>
      ${i === 0 ? `<button type="button" class="busy-btn" data-undo-guard>Hoàn tác</button>` : ""}
    </div>`).join("") || `<p class="empty">Chưa phân gác đêm nào.</p>`;
  checkGuard();
}

function checkGuard() {
  const alive = new Set(guard.members.map((m) => m.id));
  let problem = "";
  if (guard.plan.some((r) => !alive.has(r.pair.id_tv1) || !alive.has(r.pair.id_tv2))) problem = "Có cặp chưa đủ 2 người. Bấm “Sửa ca” để chọn lại.";
  else if (guard.dates.has($("g-date").value)) problem = "Đêm này đã phân gác rồi. Chọn đêm khác.";
  $("guard-problem").textContent = problem;
  $("g-submit").disabled = Boolean(problem);
  return !problem;
}
$("g-date").addEventListener("input", checkGuard);

$("guard-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (saving || !checkGuard()) return;
  saving = true;
  try {
    const { plan, step } = guard;
    const ngay = $("g-date").value;
    const created_at = new Date().toISOString();
    await saveTogether(["phan_truc_gac"], (tx) => plan.forEach(({ slot, pair }) => tx.objectStore("phan_truc_gac").put({
      ngay, buoc: step, id_ctg: pair.id, id_tgt: slot.id,
      // Lưu kèm người và giờ để sửa ca về sau không làm sai lịch sử
      id_tv1: pair.id_tv1, id_tv2: pair.id_tv2, bat_dau: slot.bat_dau, ket_thuc: slot.ket_thuc, created_at
    })));
    await renderGuard();
    toast("Đã phân gác. Lần tới mỗi cặp lùi xuống 1 ca.");
  } catch (err) {
    toast(`Chưa lưu được: ${err.message}`, "error");
  } finally {
    saving = false;
  }
});

$("guard-list").addEventListener("click", async (e) => {
  if (!e.target.closest("[data-undo-guard]")) return;
  const stamp = guard.last.created_at;
  if (!(await askConfirm("Hoàn tác đêm gác vừa phân?", "Đêm này bị xóa và các cặp trở lại ca trước đó.", "Hoàn tác"))) return;
  const rows = (await getAll("phan_truc_gac")).filter((r) => r.created_at === stamp);
  await saveTogether(["phan_truc_gac"], (tx) => rows.forEach((r) => tx.objectStore("phan_truc_gac").delete(r.id)));
  await renderGuard();
  toast("Đã hoàn tác.");
});

// --- Sửa thời gian trực và cặp trực gác ---
function addSlotRow(slot = { id: "", bat_dau: "", ket_thuc: "" }) {
  $("slot-rows").insertAdjacentHTML("beforeend", `
    <div class="setup-row" data-id="${escapeHtml(slot.id)}">
      <input type="time" value="${escapeHtml(slot.bat_dau)}" aria-label="Bắt đầu" required />
      <input type="time" value="${escapeHtml(slot.ket_thuc)}" aria-label="Kết thúc" required />
      <button type="button" class="icon-btn danger" data-drop aria-label="Xóa ca">${ICONS.trash}</button>
    </div>`);
}

$("g-setup").addEventListener("click", () => {
  const short = shortNames(guard.members);
  const pick = (id, label) => `<select aria-label="${label}"><option value="">Chọn người</option>${guard.members
    .map((m) => `<option value="${m.id}" ${m.id === id ? "selected" : ""}>${escapeHtml(short[m.id])}</option>`).join("")}</select>`;
  $("slot-rows").innerHTML = "";
  guard.slots.forEach(addSlotRow);
  $("pair-rows").innerHTML = guard.pairs.map((p, i) =>
    `<div class="setup-row" data-id="${escapeHtml(p.id)}">${pick(p.id_tv1, `Cặp ${i + 1}, người 1`)}${pick(p.id_tv2, `Cặp ${i + 1}, người 2`)}</div>`).join("");
  $("setup-problem").textContent = "";
  $("guard-dialog").showModal();
});
$("slot-add").addEventListener("click", () => addSlotRow());
$("setup-close").addEventListener("click", () => $("guard-dialog").close());
$("slot-rows").addEventListener("click", (e) => {
  if (e.target.closest("[data-drop]")) e.target.closest(".setup-row").remove();
});

$("guard-setup").addEventListener("submit", async (e) => {
  e.preventDefault();
  const read = (box) => [...$(box).children].map((row) => ({
    id: Number(row.dataset.id), v: [...row.querySelectorAll("input, select")].map((x) => x.value)
  }));
  const slots = read("slot-rows");
  const pairs = read("pair-rows");
  const people = pairs.flatMap((p) => p.v).filter(Boolean);
  const fail = (text) => { $("setup-problem").textContent = text; };
  if (!slots.length) return fail("Cần ít nhất 1 ca trực.");
  if (slots.some((s) => s.v[0] === s.v[1])) return fail("Có ca trùng giờ bắt đầu và kết thúc.");
  if (new Set(slots.map((s) => s.v[0])).size < slots.length) return fail("Có hai ca cùng giờ bắt đầu.");
  if (new Set(people).size < people.length) return fail("Có người đang nằm ở hai cặp.");
  try {
    await saveTogether(["thoi_gian_truc", "cap_truc_gac"], (tx) => {
      const store = tx.objectStore("thoi_gian_truc");
      guard.slots.filter((o) => !slots.some((s) => s.id === o.id)).forEach((o) => store.delete(o.id));
      slots.forEach(({ id, v }) => store.put({ ...(id ? { id } : {}), bat_dau: v[0], ket_thuc: v[1] }));
      pairs.forEach(({ id, v }) => tx.objectStore("cap_truc_gac").put({ id, id_tv1: Number(v[0]) || null, id_tv2: Number(v[1]) || null }));
    });
    $("guard-dialog").close();
    await renderGuard();
    toast("Đã lưu ca và cặp trực gác.");
  } catch (err) {
    fail(`Chưa lưu được: ${err.message}`);
  }
});

/* --- Đọc lịch trực của lớp từ ảnh ---
 * Ảnh được xử lý ngay trên máy, không gửi đi đâu. Lần đọc nào cũng cần mạng để tải bộ đọc chữ.
 * Lưu ở store "meta", bản ghi id = "lich_lop":
 *   ds:  [{ ngay, noi }]      các buổi lớp trực, gộp từ mọi ảnh đã đọc
 *   moc: { ngay, tieu_doi }   buổi đã biết chắc là của tiểu đội nào, các buổi khác đếm từ đây
 *   den: ngày cuối của tờ lịch mới nhất, để báo khi gửi thiếu ảnh
 */
const CLASS_NAME = "B7C24";              // tên lớp cần tìm
const CLASS_PATTERN = /B7(VB)?C24/;      // chấp nhận cả B7C24 và B7VBC24
const SQUAD_COUNT = 4;                   // số tiểu đội xoay vòng
const MY_SQUAD = 3;                      // tiểu đội cần báo
const SKIP_DAYS = [5, 6];                // bỏ thứ 6, thứ 7 (0 là chủ nhật)
const PLACES = ["Cổng 2", "Nhà 7", "Nhà quốc tế"];
const FIRST_DUTY = { ngay: "2026-12-28", noi: "Nhà 7", tieu_doi: 4 };
const OCR_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js";

const dayOf = (ngay) => new Date(`${ngay}T12:00`);
const isDutyDay = (ngay) => !SKIP_DAYS.includes(dayOf(ngay).getDay());
const dayText = (ngay) => {
  const d = dayOf(ngay);
  const [, m, day] = ngay.split("-");
  return `${d.getDay() ? `Thứ ${d.getDay() + 1}` : "Chủ nhật"}, ${day}/${m}`;
};

function loadOcr() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = OCR_URL;
    s.onload = res;
    s.onerror = () => { s.remove(); rej(new Error("không tải được bộ đọc chữ, hãy kiểm tra mạng")); };
    document.head.append(s);
  });
}

// Vẽ ảnh xoay một góc rồi tách mực khỏi giấy, chịu được chỗ tối và chỗ sáng
function inkOf(bmp, angle) {
  const scale = 2000 / Math.max(bmp.width, bmp.height);
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#999";
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.rotate(angle);
  ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;

  const sum = new Float64Array((w + 1) * (h + 1));
  const gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let line = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      gray[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11;
      line += gray[i];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + line;
    }
  }
  const r = 20;
  const ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      ink[y * w + x] = gray[y * w + x] < mean * 0.82 ? 1 : 0;
    }
  }
  return { canvas, ctx, img, px, ink, w, h };
}

// Tìm góc nghiêng: khi xoay đúng, mực dồn vào ít hàng ngang nhất
function findTilt({ ink, w, h }) {
  const points = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 5) if (ink[y * w + x]) points.push(x, y);
  let best = 0, top = 0;
  for (let deg = -8; deg <= 8; deg += 0.25) {
    const t = Math.tan((deg * Math.PI) / 180);
    const rows = new Uint32Array(h * 2);
    for (let i = 0; i < points.length; i += 2) rows[Math.round(points[i + 1] - points[i] * t + h / 2)]++;
    const score = rows.reduce((a, n) => a + n * n, 0);
    if (score > top) { top = score; best = deg; }
  }
  return (-best * Math.PI) / 180;
}

// Xoay thẳng, chuyển sang đen trắng và xóa đường kẻ bảng
async function cleanPhoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  let page = inkOf(bmp, 0);
  const angle = findTilt(page);
  if (angle) page = inkOf(bmp, angle);
  const { canvas, ctx, img, px, ink, w, h } = page;

  // Nét liền dài hơn 60 điểm là đường kẻ, chữ không dài tới vậy
  const line = new Uint8Array(w * h);
  const mark = (n, len, at) => {
    for (let a = 0; a < n; a++) {
      let start = 0;
      for (let b = 0; b <= len; b++) {
        if (b < len && ink[at(a, b)]) continue;
        if (b - start > 60) for (let k = start; k < b; k++) line[at(a, k)] = 1;
        start = b + 1;
      }
    }
  };
  mark(h, w, (y, x) => y * w + x);
  const rules = line.slice(); // chỉ đường kẻ ngang, dùng để tìm ô tiêu đề
  mark(w, h, (x, y) => y * w + x);

  for (let i = 0; i < w * h; i++) {
    const near = line[i] || line[i - 1] || line[i + 1] || line[i - w] || line[i + w];
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = ink[i] && !near ? 0 : 255;
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, rules, w, h };
}

const noAccent = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const mostCommon = (list) => {
  const count = new Map();
  list.forEach((v) => count.set(v, (count.get(v) || 0) + 1));
  return [...count].sort((a, b) => b[1] - a[1])[0] || [null, 0];
};
const addDays = (ngay, n) => { const d = dayOf(ngay); d.setDate(d.getDate() + n); return localDate(d); };

// Từ các chữ kèm vị trí, tìm những dòng có lớp cần tìm: ngày nào, cột nào
function findClass(words, pattern) {
  const code = (w) => noAccent(w.text).toUpperCase().replace(/[IL|]/g, "1").replace(/[^A-Z0-9]/g, "");
  const heading = words.map((w) => w.text).join(" ").match(/(\d{1,2})\/(\d{1,2})\/(20\d\d)/);
  const near = heading ? new Date(heading[3], heading[2] - 1, heading[1], 12) : new Date();

  // Cột ngày
  let dates = words.flatMap((w) => {
    const m = w.text.match(/^\D?(\d{1,2})\/(\d{1,2})\D?$/);
    if (!m || m[1] < 1 || m[1] > 31 || m[2] < 1 || m[2] > 12) return [];
    // Ảnh không ghi năm ở từng dòng: lấy năm gần với ngày đầu lịch nhất
    const d = [-1, 0, 1].map((k) => new Date(near.getFullYear() + k, m[2] - 1, m[1], 12))
      .sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0];
    return [{ ...w, ngay: localDate(d) }];
  });
  if (dates.length < 2) return null;
  const colX = median(dates.map((d) => d.x));
  dates = dates.filter((d) => Math.abs(d.x - colX) < 60).sort((a, b) => a.y - b.y);
  if (dates.length < 2) return null;

  // Ảnh chụp nghiêng: cột ngày lệch bao nhiêu thì các dòng cũng nghiêng bấy nhiêu
  const my = dates.reduce((t, d) => t + d.y, 0) / dates.length;
  const mx = dates.reduce((t, d) => t + d.x, 0) / dates.length;
  const tilt = -dates.reduce((t, d) => t + (d.y - my) * (d.x - mx), 0) / dates.reduce((t, d) => t + (d.y - my) ** 2, 0);
  const level = (w) => w.y - tilt * (w.x - colX);

  // Bỏ các dòng đọc trùng (ảnh được đọc hai lượt), đánh số dòng theo khoảng cách
  const pitch = median(dates.slice(1).map((d, i) => d.y - dates[i].y).filter((g) => g > 15));
  if (!pitch) return null;
  let row = 0;
  dates.forEach((d, i) => { if (i) row += Math.round((d.y - dates[i - 1].y) / pitch); d.row = row; });

  // Mỗi dòng là một ngày liên tiếp, nên ngày bị đọc sai được sửa theo các dòng còn lại
  const [first, votes] = mostCommon(dates.map((d) => addDays(d.ngay, -d.row)));
  const steady = votes >= dates.length * 0.6;

  // Hai ô sát nhau có khi bị đọc dính thành một chữ, tách lại
  const cells = words.flatMap((w) => {
    const parts = code(w).match(/B\d[A-Z]*[CK]\d{1,2}/g) || [];
    return parts.map((text, i) => ({ ...w, text, x: w.x + (i - (parts.length - 1) / 2) * (w.w / parts.length) }));
  });
  // Bề ngang một cột: khoảng cách tới ô kế bên trên cùng một dòng
  const gaps = cells.flatMap((a) => {
    const right = cells.filter((b) => b.x - a.x > 60 && Math.abs(level(b) - level(a)) < pitch * 0.4).map((b) => b.x - a.x);
    return right.length ? [[a.y, Math.min(...right)]] : [];
  });
  const width = gaps.length ? median(gaps.map((g) => g[1])) : 200;
  const sure = gaps.filter((g) => Math.abs(g[1] - width) < width * 0.35);
  const widthAt = sure.length > 5 ? fitLine(sure) : () => width; // ảnh chéo thì cột rộng hẹp dần
  const dateAt = fitLine(dates.map((d) => [d.y, d.x])); // ảnh chéo thì cột ngày cũng xiên
  // Gom các ô thẳng hàng dọc thành cột 1, 2, 3...
  const colOf = new Map();
  const slot = (w) => (w.x - dateAt(w.y)) / widthAt(w.y);
  let col = 0, before = -Infinity;
  [...cells].sort((a, b) => slot(a) - slot(b)).forEach((w) => {
    if (slot(w) - before > 0.35) col++;
    before = slot(w);
    colOf.set(w, col);
  });

  const found = new Map();
  const grid = []; // mọi ô đọc được, để biết mỗi cột nằm ở đâu
  const byCode = new Map(); // mỗi tên lớp xuất hiện ở những ngày nào
  const seen = new Map(); // mỗi ngày đọc được những cột nào
  for (const w of cells) {
    // Dò từng cột sang trái tới cột ngày, nên ảnh chụp chéo vẫn đúng dòng
    let cur = w;
    while (cur.x - dateAt(cur.y) > width * 1.5) {
      const left = cells.filter((c) => c.x < cur.x - width * 0.5 && c.x > cur.x - width * 1.5);
      if (!left.length) break;
      const next = left.reduce((a, b) => (Math.abs(level(b) - level(cur)) < Math.abs(level(a) - level(cur)) ? b : a));
      if (Math.abs(level(next) - level(cur)) > pitch * 0.45) break;
      cur = next;
    }
    const y = level(cur);
    const at = dates.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a));
    const gap = Math.round((y - at.y) / pitch);
    if (gap && !steady) continue;
    const ngay = steady ? addDays(first, at.row + gap) : at.ngay;
    const col = colOf.get(w);
    grid.push({ col, row: at.row + gap, x: w.x, y: w.y });
    byCode.set(w.text, (byCode.get(w.text) || new Set()).add(ngay));
    seen.set(ngay, (seen.get(ngay) || new Set()).add(col));
    if (pattern.test(code(w)) && !found.has(`${ngay}/${col}`)) found.set(`${ngay}/${col}`, { ngay, col });
  }

  const all = dates.map((d) => (steady ? addDays(first, d.row) : d.ngay)).sort();
  // Ngày có ít ô hơn các ngày khác là ngày còn ô chưa đọc được
  const tu = all[0], den = all.at(-1);
  const [full] = mostCommon([...seen.values()].map((v) => v.size));
  const sot = [];
  for (let d = tu; steady && d <= den; d = addDays(d, 1)) if ((seen.get(d)?.size || 0) < full) sot.push(d);
  // Tên chỉ khác một ký tự và chỉ xuất hiện một ngày: có thể là lớp mình bị đọc nhầm
  for (const [name, days] of byCode) {
    const near = name.length === CLASS_NAME.length && [...name].filter((ch, i) => ch !== CLASS_NAME[i]).length === 1;
    const [d] = days;
    if (near && days.size === 1 && !pattern.test(name) && !sot.includes(d) && ![...found.values()].some((f) => f.ngay === d)) sot.push(d);
  }

  // Ngày ở dòng đầu có thể không đọc được: lấy dòng nhỏ nhất trong mọi cột, đừng tin riêng cột ngày
  const top = Math.min(0, ...grid.map((g) => g.row));
  const heads = [...new Set(grid.map((g) => g.col))].sort((a, b) => a - b)
    .map((col) => grid.filter((g) => g.col === col))
    .filter((cells) => new Set(cells.map((g) => g.row)).size >= Math.max(2, dates.at(-1).row * 0.3))
    .map((cells) => ({ col: cells[0].col, ...headCell(cells, top, pitch, width) }));
  return { list: [...found.values()], heads, tu, den, sot: sot.sort() };
}

// Đường thẳng hợp nhất qua các điểm, trả về hàm tính giá trị
function fitLine(points) {
  const n = points.length;
  const ma = points.reduce((t, p) => t + p[0], 0) / n, mb = points.reduce((t, p) => t + p[1], 0) / n;
  const k = points.reduce((t, p) => t + (p[0] - ma) * (p[1] - mb), 0) / (points.reduce((t, p) => t + (p[0] - ma) ** 2, 0) || 1);
  return (a) => mb + k * (a - ma);
}

// Ô tiêu đề nằm ngay trên dòng đầu của cột. Suy ra từ các ô bên dưới nên ảnh chéo vẫn đúng chỗ
function headCell(cells, top, pitch, width) {
  const yAt = fitLine(cells.map((g) => [g.row, g.y]));
  const xAt = fitLine(cells.map((g) => [g.y, g.x]));
  const step = yAt(top + 1) - yAt(top) || pitch;
  const bottom = yAt(top) - step * 0.5;
  return { x: xAt(bottom - step), bottom, step, width };
}

// Các vùng có thể là ô tiêu đề: ưu tiên theo đường kẻ, sau đó thử vài chiều cao thường gặp
function headBoxes({ x, bottom, step, width }, { rules, w, h }) {
  const from = Math.max(0, Math.round(x - width * 0.35)), to = Math.min(w, Math.round(x + width * 0.35));
  const ruled = (y) => {
    let n = 0;
    for (let c = from; c < to; c += 3) {
      for (let d = -5; d <= 5; d++) if (rules[(y + d) * w + c]) { n++; break; }
    }
    return n > ((to - from) / 3) * 0.6;
  };
  const search = (a, b) => {
    for (let y = Math.round(a); y > b; y--) if (y > 5 && y < h - 6 && ruled(y)) return y;
    return null;
  };
  const low = search(bottom + step * 0.3, bottom - step * 0.45);
  const base = low ?? bottom;
  const high = search(base - step * 0.7, base - step * 4);
  const tops = [...(high ? [high - 4] : []), base - step * 2.2, base - step * 1.2, base - step * 3];
  return tops.map((y) => Math.max(0, y)).filter((y) => base - y > 15).map((y) => ({
    left: Math.max(0, x - width * 0.49), top: y, width: width * 0.98, height: base - y + 4
  }));
}

// Cắt ô ra, phóng to và chừa lề trắng để bộ đọc chữ nhìn rõ hơn
function cutCell(canvas, box) {
  const k = Math.max(1, Math.min(3, 170 / (box.height / 2)));
  const pad = 30;
  const cut = Object.assign(document.createElement("canvas"), { width: Math.round(box.width * k) + pad * 2, height: Math.round(box.height * k) + pad * 2 });
  const ctx = cut.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cut.width, cut.height);
  ctx.drawImage(canvas, box.left, box.top, box.width, box.height, pad, pad, box.width * k, box.height * k);
  return cut;
}

const plainText = (t) => noAccent(t).toLowerCase().replace(/[^a-z0-9]/g, "");

// Giống nhau bao nhiêu phần (0 tới 1). Số phải khớp hẳn, để "Cổng 1" không bị nhận thành "Cổng 2"
function likeness(a, b) {
  a = plainText(a);
  b = plainText(b);
  if (!a || !b || a.replace(/\D/g, "") !== b.replace(/\D/g, "")) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
    prev = cur;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}

// Chọn nơi trực khớp nhất. Bỏ vết bẩn: chữ cái đứng một mình và tên lớp lọt vào từ dòng dưới
function matchPlace(text, places) {
  const words = text.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/)
    .filter((t) => (t.length > 1 || /\d/.test(t)) && !/^B\d.*\d$/i.test(t));
  const raw = words.join(" ");
  // Thử cả từng đoạn chữ liền nhau, vì hai đầu có thể dính chữ thừa
  let best = { noi: "", diem: 0 };
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j <= Math.min(words.length, i + 5); j++) {
      for (const noi of places) {
        const diem = likeness(words.slice(i, j).join(""), noi);
        if (diem > best.diem) best = { noi, diem };
      }
    }
  }
  return { ...best, raw };
}

async function readRoster(file, pattern = CLASS_PATTERN, onProgress = () => {}, known = []) {
  const [page] = await Promise.all([cleanPhoto(file), loadOcr()]);
  const { canvas } = page;
  let pass = 0;
  const worker = await Tesseract.createWorker("vie", 1, {
    logger: (m) => { if (m.status === "recognizing text" && pass < 2) onProgress((pass + m.progress) / 2); }
  });
  try {
    const read = async (allow) => {
      await worker.setParameters({ tessedit_pageseg_mode: "6", tessedit_char_whitelist: allow });
      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      return (data.blocks || []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines).flatMap((l) => l.words)
        .map(({ text, bbox: b }) => ({ text, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w: b.x1 - b.x0 }));
    };
    const words = await read("");
    pass = 1;
    words.push(...await read("0123456789BCKV/"));
    pass = 2;
    const result = findClass(words, pattern);
    if (!result) return null;

    // Đọc riêng ô tiêu đề của từng cột để biết nơi trực
    await worker.setParameters({ tessedit_char_whitelist: "" });
    const places = [...new Set([...PLACES, ...known])];
    const heads = [];
    for (const head of result.heads) {
      let best = { noi: "", diem: 0, raw: "" };
      for (const box of headBoxes(head, page)) {
        const { data } = await worker.recognize(cutCell(canvas, box));
        const got = matchPlace(data.text, places);
        if (got.diem > best.diem) best = got;
        else if (!best.raw) best.raw = got.raw;
        if (best.diem >= 0.8 || /^\p{L}{3,}\s\d+$/u.test(got.raw)) break;
      }
      heads.push({ col: head.col, ...best, chac: best.diem >= 0.6 });
    }

    // Cột chưa đọc rõ: nếu các cột còn lại đúng thứ tự quen thuộc thì suy ra, và báo để xem lại
    const inOrder = heads.length === PLACES.length && heads.some((c) => c.chac) && heads.every((c, i) => !c.chac || c.noi === PLACES[i]);
    const list = result.list.map(({ ngay, col }) => {
      const i = heads.findIndex((c) => c.col === col);
      const c = heads[i];
      if (c?.chac) return { ngay, noi: c.noi };
      // Tên lạ nhưng đọc trọn vẹn (như "Cổng 1") thì giữ nguyên chữ trên ảnh, không đoán
      const fresh = /^\p{L}{3,}(\s\p{L}+)*\s?\d+$/u.test(c?.raw || "");
      return { ngay, noi: fresh ? c.raw : inOrder && c ? PLACES[i] : c?.raw || "", doan: true };
    });
    return { ...result, list: list.sort((a, b) => a.ngay.localeCompare(b.ngay)), cot: heads };
  } finally {
    await worker.terminate();
  }
}

// --- Lịch trực của lớp và lượt của từng tiểu đội ---
let duty = null;   // bản ghi "lich_lop" đang hiển thị
let review = null; // phần đang xem lại: { tu, den } của ảnh, hoặc {} khi sửa tay

async function loadDuty() {
  const saved = (await getAll("meta")).find((m) => m.id === "lich_lop");
  if (saved?.ds && saved.moc) return saved;
  const { ngay, noi, tieu_doi } = FIRST_DUTY;
  return { id: "lich_lop", ds: [{ ngay, noi }], moc: { ngay, tieu_doi }, den: ngay };
}

// Bỏ thứ 6, thứ 7 rồi đếm lượt 1, 2, 3, 4 tính từ buổi mốc
function squadTurns({ ds, moc }) {
  const list = ds.filter((d) => isDutyDay(d.ngay)).sort((a, b) => a.ngay.localeCompare(b.ngay));
  const base = list.filter((d) => d.ngay < moc.ngay).length;
  return list.map((d, i) => ({ ...d, tieu_doi: ((((moc.tieu_doi - 1 + i - base) % SQUAD_COUNT) + SQUAD_COUNT) % SQUAD_COUNT) + 1 }));
}

const dutyDate = (ngay) => `${dayText(ngay)}/${ngay.slice(0, 4)}`;

function dutyNews(turns) {
  const today = localDate(new Date());
  const mine = turns.filter((t) => t.tieu_doi === MY_SQUAD && t.ngay >= today);
  if (mine.length) {
    const days = Math.round((dayOf(mine[0].ngay) - dayOf(today)) / 86400000);
    return {
      on: true,
      title: `${dutyDate(mine[0].ngay)} tại ${mine[0].noi}`,
      text: `Tiểu đội ${MY_SQUAD} trực ${days === 0 ? "hôm nay" : days === 1 ? "ngày mai" : `sau ${days} ngày nữa`}.`
        + (mine.length > 1 ? ` Buổi sau nữa: ${mine.slice(1).map((t) => `${dutyDate(t.ngay)} tại ${t.noi}`).join("; ")}.` : "")
    };
  }
  const last = turns.at(-1);
  const wait = last ? ((MY_SQUAD - last.tieu_doi - 1 + SQUAD_COUNT) % SQUAD_COUNT) + 1 : 0;
  return {
    on: false,
    title: `Chưa đến lịch trực của tiểu đội ${MY_SQUAD}`,
    text: last
      ? `Buổi cuối đã có lịch là ${dayText(last.ngay)}, tiểu đội ${last.tieu_doi}. ${wait === 1 ? "Buổi kế tiếp là tới lượt" : `Tới lượt ở buổi thứ ${wait} sau đó`}. Có lịch mới thì gửi ảnh tiếp theo.`
      : "Chọn ảnh lịch trực để bắt đầu."
  };
}

async function renderDuty() {
  duty = await loadDuty();
  const turns = squadTurns(duty);
  const news = dutyNews(turns);
  renderDutyRemind(turns);
  const today = localDate(new Date());
  $("duty-news").classList.toggle("on", news.on);
  $("duty-title").textContent = news.title;
  $("duty-text").textContent = news.text;
  $("duty-list").innerHTML = turns.slice(-8).map((t, i) => `
    <li class="guard-row ${t.tieu_doi === MY_SQUAD ? "mine" : ""} ${t.ngay < today ? "past" : ""}" style="--i:${i}">
      <span class="guard-time">${escapeHtml(dayText(t.ngay))}</span>
      <span class="card-body">${escapeHtml(t.noi)}</span>
      <strong>Tiểu đội ${t.tieu_doi}</strong>
    </li>`).join("");

  // Chỉnh lượt nếu các tiểu đội đổi buổi cho nhau
  const at = turns.find((t) => t.ngay >= today) || turns.at(-1);
  $("duty-fix").hidden = !at;
  if (at) {
    $("duty-fix-label").textContent = `Buổi ${dayText(at.ngay)} là của`;
    $("duty-squad").dataset.ngay = at.ngay;
    $("duty-squad").innerHTML = Array.from({ length: SQUAD_COUNT }, (_, i) =>
      `<option value="${i + 1}" ${i + 1 === at.tieu_doi ? "selected" : ""}>Tiểu đội ${i + 1}</option>`).join("");
  }
}

// --- Nhắc buổi trực của tiểu đội mình qua lịch điện thoại ---
// truoc: số ngày trước buổi trực, gio: giờ báo. Muốn đổi giờ nhắc thì sửa ở đây
const DUTY_REMINDERS = [{ truoc: 2, gio: "07:00" }];
let dutyReminders = [];

const calTime = (d) => d.toISOString().replace(/[-:]|\.\d+/g, "");

function renderDutyRemind(turns) {
  dutyReminders = turns.filter((t) => t.tieu_doi === MY_SQUAD).flatMap((t) => DUTY_REMINDERS.map(({ truoc, gio }) => {
    const start = new Date(`${addDays(t.ngay, -truoc)}T${gio}`);
    return {
      start, end: new Date(start.getTime() + 15 * 60000),
      id: `${t.ngay}-${truoc}-${gio.replace(":", "")}-${encodeURIComponent(t.noi)}`,
      ten: `Tiểu đội ${MY_SQUAD} trực ${dayText(t.ngay)} tại ${t.noi}`
    };
  })).filter((r) => r.start > new Date()).sort((a, b) => a.start - b.start);
  $("duty-remind").hidden = !dutyReminders.length;
  const next = dutyReminders[0];
  if (next) $("duty-google").href = `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE", text: next.ten, dates: `${calTime(next.start)}/${calTime(next.end)}`
  })}`;
}

$("duty-remind-add").addEventListener("click", async () => {
  const text = (s) => s.replace(/[\\;,]/g, "\\$&");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tieu doi//Lich truc//VI", "METHOD:PUBLISH",
    ...dutyReminders.flatMap((r) => [
      "BEGIN:VEVENT", `UID:${r.id}@tieu-doi`, `DTSTAMP:${calTime(new Date())}`,
      `DTSTART:${calTime(r.start)}`, `DTEND:${calTime(r.end)}`, `SUMMARY:${text(r.ten)}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(r.ten)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"
    ]), "END:VCALENDAR", ""];
  try {
    await giveFile(new Blob([lines.join("\r\n")], { type: "text/calendar" }), "lich-truc-tieu-doi.ics");
  } catch (err) { toast(`Chưa tạo được lịch: ${err.message}`, "error"); }
});

const saveDuty = (next) => saveTogether(["meta"], (tx) => tx.objectStore("meta").put(next));

$("duty-squad").addEventListener("change", async (e) => {
  await saveDuty({ ...duty, moc: { ngay: e.target.dataset.ngay, tieu_doi: Number(e.target.value) } });
  await renderDuty();
  toast("Đã đổi lượt, các buổi khác được tính lại.");
});

function addDutyRow(d = { ngay: "", noi: "" }) {
  $("duty-rows").insertAdjacentHTML("beforeend", `
    <div class="setup-row ${d.doan ? "doubt" : ""}">
      <input type="date" value="${escapeHtml(d.ngay)}" aria-label="Ngày trực" required />
      <input value="${escapeHtml(d.noi)}" list="places" placeholder="Nơi trực" aria-label="Nơi trực" required />
      <button type="button" class="icon-btn danger" data-drop aria-label="Xóa buổi này">${ICONS.trash}</button>
      <small class="meta"></small>
    </div>`);
  dutyRowNote($("duty-rows").lastElementChild);
}
function dutyRowNote(row) {
  const ngay = row.querySelector("input").value;
  row.querySelector("small").textContent = !ngay ? "" : dayText(ngay) + (isDutyDay(ngay) ? "" : " (không tính lượt)");
}

function openReview(list, note, range = {}) {
  review = range;
  $("duty-rows").innerHTML = "";
  list.forEach(addDutyRow);
  $("duty-note").textContent = note;
  $("duty-review").hidden = false;
}
function closeReview() {
  review = null;
  $("duty-review").hidden = true;
  URL.revokeObjectURL($("duty-photo").src);
  $("duty-photo").removeAttribute("src");
  $("duty-photo-box").hidden = true;
}

$("places").innerHTML = PLACES.map((p) => `<option>${escapeHtml(p)}</option>`).join("");
$("duty-add").addEventListener("click", () => addDutyRow());
$("duty-cancel").addEventListener("click", closeReview);
$("duty-edit").addEventListener("click", () => {
  closeReview();
  openReview([...duty.ds].sort((a, b) => a.ngay.localeCompare(b.ngay)), "Sửa các buổi đã lưu.");
});
$("duty-rows").addEventListener("input", (e) => dutyRowNote(e.target.closest(".setup-row")));
$("duty-rows").addEventListener("click", (e) => {
  if (e.target.closest("[data-drop]")) e.target.closest(".setup-row").remove();
});

$("duty-file").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file || $("duty-file").disabled) return;
  const status = (text) => { $("duty-status").textContent = text; };
  closeReview();
  $("duty-file").disabled = true;
  status("Đang chuẩn bị ảnh...");
  try {
    const known = duty.ds.map((d) => d.noi).filter((noi) => noi && !/B\d\w*\d/i.test(noi)); // nơi bạn từng nhập tay
    const found = await readRoster(file, CLASS_PATTERN, (p) => status(`Đang đọc ảnh ${Math.round(p * 100)}%`), known);
    if (!found) {
      status("Không đọc được bảng lịch. Chụp lại cho thẳng, đủ sáng, thấy rõ cả bảng rồi thử lại.");
      return;
    }
    status("");
    const span = `${dayText(found.tu)} đến ${dayText(found.den)}`;
    let note = found.list.length
      ? `Lịch từ ${span}, thấy ${found.list.length} buổi của ${CLASS_NAME}. So lại với ảnh rồi bấm Lưu.`
      : `Lịch từ ${span}, không thấy ${CLASS_NAME}. Nếu trong ảnh có, bấm “Thêm buổi” để nhập tay.`;
    if (found.list.some((d) => d.doan)) note += " Nơi trực ở ô viền vàng đọc chưa rõ, xem lại giúp.";
    if (found.sot?.length) note += ` Có ô đọc chưa chắc ở ${found.sot.map(dayText).join("; ")}, xem ảnh và thêm buổi nếu là ${CLASS_NAME}.`;
    if (found.tu > addDays(duty.den, 1)) {
      note += ` Còn thiếu lịch từ ${dayText(addDays(duty.den, 1))} đến ${dayText(addDays(found.tu, -1))}, nên lượt có thể bị lệch.`;
    }
    openReview(found.list, note, { tu: found.tu, den: found.den });
    $("duty-photo").src = URL.createObjectURL(file);
    $("duty-photo-box").hidden = false;
  } catch (err) {
    status(`Chưa đọc được ảnh: ${err.message || err}`);
  } finally {
    $("duty-file").disabled = false;
  }
});

$("duty-review").addEventListener("submit", async (e) => {
  e.preventDefault();
  const rows = [...$("duty-rows").children].map((row) => {
    const [ngay, noi] = [...row.querySelectorAll("input")].map((x) => x.value.trim());
    return { ngay, noi };
  });
  // Ngày nằm trong tờ lịch mới thì thay bằng bản mới, nên ngày trùng giữa hai ảnh chỉ tính một lần
  const { tu, den } = review;
  const kept = tu ? duty.ds.filter((d) => (d.ngay < tu || d.ngay > den) && !rows.some((r) => r.ngay === d.ngay)) : [];
  const ds = [...new Map([...kept, ...rows].map((d) => [`${d.ngay}/${d.noi}`, d])).values()];
  const next = { ...duty, ds, den: den && den > duty.den ? den : duty.den };
  // Nếu buổi mốc bị xóa thì lấy một buổi cũ còn lại làm mốc để không mất lượt
  if (!ds.some((d) => d.ngay === duty.moc.ngay)) {
    const other = squadTurns(duty).find((t) => ds.some((d) => d.ngay === t.ngay));
    if (other) next.moc = { ngay: other.ngay, tieu_doi: other.tieu_doi };
  }
  try {
    await saveDuty(next);
    closeReview();
    await renderDuty();
    const news = dutyNews(squadTurns(next));
    toast(news.on ? `Tiểu đội ${MY_SQUAD} trực ${news.title}.` : `${news.title}.`);
  } catch (err) {
    toast(`Chưa lưu được: ${err.message}`, "error");
  }
});

/* --- Trực lễ ---
 * thoi_gian_nghi: { id, tu, den, so_ngay, ten }            các đợt nghỉ
 * cap_truc_le:    { id, dot, thu_tu, thanh_vien: [id...] } các nhóm ở lại trực, cùng "dot" là một lần chia
 * phan_nghi_le:   { id, dot, id_tgn, id_ctl, thanh_vien, thay, tra, ... } mỗi đợt đã phân là một dòng
 *   thay: [{ nghi, thay, bu }]  ai báo bận, ai trực thay, có phải trực bù không
 *   tra:  [{ no, cho }]         lần này "no" trực bù vào chỗ của "cho"
 * Nhóm được xoay lần lượt, hết nhóm cuối thì quay về nhóm đầu.
 */
let holiday = null; // dữ liệu đang hiển thị ở tab Trực lễ
let holidaySeeding = null;
let swapDraft = null;
const holidayDraft = { pick: null, busy: new Set(), chosen: new Map(), makeUp: true };

function resetHolidayDraft() {
  holidayDraft.busy.clear();
  holidayDraft.chosen.clear();
  holidayDraft.makeUp = true;
}

// Chia nhóm đều nhau. Chia hết thì mỗi người đúng một nhóm. Không chia hết (như 5 người)
// thì lấy nối tiếp vòng quanh danh sách, đủ số nhóm để ai cũng trực số lần bằng nhau.
function splitGroups(ids, size) {
  const n = ids.length;
  if (!n) return [];
  const k = Math.min(Math.max(1, size), n);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  return Array.from({ length: n / gcd(n, k) }, (_, g) => Array.from({ length: k }, (_, i) => ids[(g * k + i) % n]));
}

// Đọc lại lịch sử để biết ai còn phải trực bù cho ai
function holidayDebts(rows) {
  const debts = [];
  for (const r of rows) {
    for (const t of r.tra || []) {
      const i = debts.findIndex((d) => d.no === t.no && d.cho === t.cho);
      if (i >= 0) debts.splice(i, 1);
    }
    for (const t of r.thay || []) if (t.bu) debts.push({ no: t.nghi, cho: t.thay });
  }
  return debts;
}

function planHoliday(group, debts, order, busy, chosen) {
  const used = new Set();
  const slots = group.map((member) => {
    // Người từng được thay sẽ trực bù đúng lượt của người đã thay mình
    const debt = debts.find((d) => d.cho === member && !used.has(d.no) && !group.includes(d.no) && order.includes(d.no));
    if (debt) used.add(debt.no);
    return { due: debt ? debt.no : member, debt };
  });
  const taken = new Set(slots.map((s) => s.due));
  const free = (id) => order.includes(id) && !busy.has(id) && !taken.has(id);
  const picked = new Map();
  for (const { due } of slots) {
    const sub = chosen.get(due);
    if (busy.has(due) && sub && free(sub)) { picked.set(due, sub); taken.add(sub); }
  }
  const rows = slots.map((s) => {
    if (!busy.has(s.due)) return { ...s, worker: s.due };
    let worker = picked.get(s.due);
    if (!worker) {
      worker = order.find(free) ?? null;
      if (worker) taken.add(worker);
    }
    return { ...s, worker };
  });
  return { rows, spare: order.filter(free) };
}

const shortDate = (ngay) => { const [, m, d] = ngay.split("-").map(Number); return `${d}/${m}`; };
const periodText = (p) => `${p.tu === p.den ? shortDate(p.tu) : `${shortDate(p.tu)}-${shortDate(p.den)}`} (nghỉ ${String(p.so_ngay).padStart(2, "0")} ngày)`;

const holidayStores = () => Promise.all(["thoi_gian_nghi", "cap_truc_le", "phan_nghi_le", "thanh_vien"].map(getAll));

function saveGroups(groups) {
  const dot = new Date().toISOString();
  return saveTogether(["cap_truc_le"], (tx) => {
    const store = tx.objectStore("cap_truc_le");
    store.clear();
    groups.forEach((thanh_vien, thu_tu) => store.put({ dot, thu_tu, thanh_vien }));
  });
}

function seedHoliday() {
  holidaySeeding ??= (async () => {
    const [, groups, , members] = await holidayStores();
    if (groups.length || !members.length) return;
    await saveGroups(splitGroups(members.map((m) => m.id).sort((a, b) => a - b), 4));
  })().finally(() => { holidaySeeding = null; });
  return holidaySeeding;
}

async function renderHoliday() {
  const [periods, groups, rows, members] = await holidayStores();
  members.sort((a, b) => a.id - b.id);
  groups.sort((a, b) => a.thu_tu - b.thu_tu);
  periods.sort((a, b) => a.tu.localeCompare(b.tu));
  rows.sort((a, b) => a.id - b.id);

  const count = Object.fromEntries(members.map((m) => [m.id, 0]));
  rows.forEach((r) => r.thanh_vien.forEach((id) => { if (id in count) count[id]++; }));
  const done = groups.length ? rows.filter((r) => r.dot === groups[0].dot).length : 0;
  const waiting = periods.filter((p) => !rows.some((r) => r.id_tgn === p.id));

  const pick = $("h-pick");
  if (!waiting.some((p) => p.id === holidayDraft.pick)) {
    holidayDraft.pick = waiting[0]?.id ?? null;
    resetHolidayDraft();
  }
  pick.innerHTML = waiting.map((p) =>
    `<option value="${escapeHtml(p.id)}">${escapeHtml(periodText(p))}${p.ten ? ` ${escapeHtml(p.ten)}` : ""}</option>`).join("")
    || `<option value="">Chưa có đợt nghỉ nào</option>`;
  if (holidayDraft.pick) pick.value = holidayDraft.pick;
  pick.disabled = !waiting.length;
  $("h-edit").hidden = !waiting.length;

  for (const id of [...holidayDraft.busy]) if (!(id in count)) holidayDraft.busy.delete(id);
  holiday = {
    waiting, groups, rows, members, count, done,
    names: Object.fromEntries(members.map((m) => [m.id, m.ten_thanh_vien])),
    short: shortNames(members),
    index: groups.length ? done % groups.length : 0,
    debts: holidayDebts(rows)
  };
  renderHolidayPlan();
  renderHolidayList();
}

// Người của nhóm sắp trực, trừ ai đã có người trực bù giúp
function nextInLine(i) {
  const { groups, debts } = holiday;
  return (groups[i]?.thanh_vien || []).filter((id) => !debts.some((d) => d.cho === id));
}

function subOptions(ids, selected, next) {
  const part = (label, list) => (list.length ? `<optgroup label="${label}">${list.map((id) =>
    `<option value="${id}" ${id === selected ? "selected" : ""}>${escapeHtml(holiday.names[id])}</option>`).join("")}</optgroup>` : "");
  return part("Trực đợt sau (nên chọn)", ids.filter((id) => next.has(id))) + part("Người khác", ids.filter((id) => !next.has(id)));
}

function renderHolidayPlan() {
  const { groups, index, done, debts, names, short, members, count, rows, waiting } = holiday;
  const group = groups[index];
  const period = holiday.period = waiting.find((p) => p.id === holidayDraft.pick);
  const last = new Set(rows.at(-1)?.thanh_vien || []);
  // Ưu tiên người thay thuộc nhóm trực đợt sau: khi đó người bận có tên ngay ở đợt sau, người thay được loại ra
  const next = new Set(nextInLine((index + 1) % (groups.length || 1)));
  const order = members.map((m) => m.id).sort((a, b) => next.has(b) - next.has(a) || last.has(a) - last.has(b) || count[a] - count[b] || a - b);
  const plan = holiday.plan = group ? planHoliday(group.thanh_vien, debts, order, holidayDraft.busy, holidayDraft.chosen) : { rows: [], spare: [] };
  const name = (id) => escapeHtml(names[id] || "Người đã xóa");
  const face = (id) => escapeHtml(short[id] || "?");

  $("holiday-title").textContent = group
    ? `Vòng ${Math.floor(done / groups.length) + 1}, nhóm ${index + 1}/${groups.length} (${group.thanh_vien.length} người)`
    : "Chưa có nhóm trực";
  $("holiday-plan").innerHTML = plan.rows.map((r, i) => {
    if (r.worker === r.due) {
      return `
        <li class="plan-row" style="--i:${i}">
          <span class="avatar">${face(r.due)}</span>
          <div class="card-body"><strong>${name(r.due)}</strong>${r.debt ? `<div class="meta">Trực bù cho ${name(r.debt.cho)}</div>` : ""}</div>
          <button type="button" class="busy-btn" data-busy="${r.due}">Báo bận</button>
        </li>`;
    }
    const options = subOptions(order.filter((id) => id === r.worker || plan.spare.includes(id)), r.worker, next);
    return `
      <li class="plan-row swapped" style="--i:${i}">
        <span class="avatar">${r.worker ? face(r.worker) : "?"}</span>
        <div class="card-body">
          <div class="meta"><s>${name(r.due)}</s> bận, người thay:</div>
          ${r.worker ? `<select data-sub="${r.due}" aria-label="Người thay ${name(r.due)}">${options}</select>` : `<strong class="warn">Hết người rảnh</strong>`}
        </div>
        <button type="button" class="busy-btn on" data-busy="${r.due}">Hết bận</button>
      </li>`;
  }).join("");
  $("h-makeup-row").hidden = !plan.rows.some((r) => r.worker !== r.due);
  $("h-makeup").checked = holidayDraft.makeUp;

  const inGroups = new Set(groups.flatMap((g) => g.thanh_vien));
  let problem = "";
  let block = true;
  if (!group) problem = "Bấm “Nhóm trực” để chia nhóm.";
  else if ([...inGroups].some((id) => !(id in names))) problem = "Có người trong nhóm đã bị xóa. Bấm “Nhóm trực” để chia lại.";
  else if (plan.rows.some((r) => !r.worker)) problem = "Không đủ người rảnh để thay.";
  else if (!period) problem = "Thêm một đợt nghỉ để phân trực.";
  else {
    block = false;
    if (members.some((m) => !inGroups.has(m.id))) problem = "Có người mới chưa nằm trong nhóm nào. Bấm “Nhóm trực” để chia lại.";
  }
  $("holiday-problem").textContent = problem;
  $("h-submit").disabled = block;
}

function toggleHolidayBusy(id) {
  if (holidayDraft.busy.has(id)) {
    holidayDraft.busy.delete(id);
    holidayDraft.chosen.delete(id);
  } else holidayDraft.busy.add(id);
  renderHolidayPlan();
}
$("holiday-plan").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-busy]");
  if (btn) toggleHolidayBusy(Number(btn.dataset.busy));
});
$("holiday-plan").addEventListener("change", (e) => {
  if (!e.target.dataset.sub) return;
  holidayDraft.chosen.set(Number(e.target.dataset.sub), Number(e.target.value));
  renderHolidayPlan();
});
$("h-makeup").addEventListener("change", (e) => { holidayDraft.makeUp = e.target.checked; });
$("h-pick").addEventListener("change", (e) => {
  holidayDraft.pick = Number(e.target.value);
  resetHolidayDraft();
  renderHolidayPlan();
});

$("holiday-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (saving || $("h-submit").disabled) return;
  saving = true;
  try {
    const { period, plan, groups, index } = holiday;
    await saveTogether(["phan_nghi_le"], (tx) => tx.objectStore("phan_nghi_le").put({
      dot: groups[index].dot, id_tgn: period.id, id_ctl: groups[index].id, nhom: index + 1,
      // Lưu kèm ngày nghỉ để lịch sử không đổi khi sửa hoặc xóa đợt nghỉ
      tu: period.tu, den: period.den, so_ngay: period.so_ngay, ten: period.ten,
      thanh_vien: plan.rows.map((r) => r.worker),
      thay: plan.rows.filter((r) => r.worker !== r.due).map((r) => ({ nghi: r.due, thay: r.worker, bu: holidayDraft.makeUp })),
      tra: plan.rows.filter((r) => r.debt).map((r) => ({ no: r.debt.no, cho: r.debt.cho })),
      created_at: new Date().toISOString()
    }));
    holidayDraft.pick = null;
    await renderHoliday();
    toast(`Đã phân ${plan.rows.length} người trực ${periodText(period)}.`);
  } catch (err) {
    toast(`Chưa lưu được: ${err.message}`, "error");
  } finally {
    saving = false;
  }
});

function renderHolidayList() {
  const { rows, names } = holiday;
  const name = (id) => escapeHtml(names[id] || "Người đã xóa");
  $("h-export").hidden = !rows.length;
  $("holiday-list").innerHTML = [...rows].reverse().map((r, i) => {
    const people = r.thanh_vien.map((id) => {
      const swap = r.thay.find((t) => t.thay === id);
      return `<li class="${swap ? "swapped" : ""}">${name(id)}${swap ? ` <small>thay ${name(swap.nghi)}</small>` : ""}</li>`;
    }).join("");
    return `
      <div class="card history" style="--i:${i}">
        <div class="card-body">
          <strong>${escapeHtml(periodText(r))}</strong>
          <div class="meta">${r.ten ? `${escapeHtml(r.ten)} · ` : ""}nhóm ${r.nhom} · ${r.thanh_vien.length} người</div>
          <ul class="people">${people}</ul>
        </div>
        <div class="card-tools">
          <button type="button" class="busy-btn" data-swap="${r.id}">Đổi người</button>
          ${i === 0 ? `<button type="button" class="busy-btn on" data-undo-holiday>Hoàn tác</button>` : ""}
        </div>
      </div>`;
  }).join("") || `<p class="empty">Chưa phân đợt nào. Thêm đợt nghỉ rồi bấm “Phân trực lễ”.</p>`;
}

$("holiday-list").addEventListener("click", async (e) => {
  const swap = e.target.closest("[data-swap]");
  if (swap) openSwap(holiday.rows.find((r) => r.id === Number(swap.dataset.swap)));
  if (!e.target.closest("[data-undo-holiday]")) return;
  const last = holiday.rows.at(-1);
  if (!(await askConfirm("Hoàn tác đợt vừa phân?", `Bỏ danh sách trực ${periodText(last)}. Nhóm này sẽ trực ở lần phân kế tiếp.`, "Hoàn tác"))) return;
  await saveTogether(["phan_nghi_le"], (tx) => tx.objectStore("phan_nghi_le").delete(last.id));
  await renderHoliday();
  toast("Đã hoàn tác.");
});

document.querySelectorAll("#tab-holiday [data-close]").forEach((b) =>
  b.addEventListener("click", () => b.closest("dialog").close()));

// --- Đổi người sau khi đã phân (báo bận đột xuất) ---
function openSwap(row) {
  swapDraft = { row, now: [...row.thanh_vien] };
  $("swap-title").textContent = `Đổi người trực ${periodText(row)}`;
  $("swap-makeup").checked = true;
  renderSwap();
  $("swap-dialog").showModal();
}
function renderSwap() {
  const { row, now } = swapDraft;
  const { members, short, index } = holiday;
  const next = new Set(nextInLine(index));
  $("swap-rows").innerHTML = now.map((id, i) => {
    const own = id in holiday.names ? `<option value="${id}" selected>${escapeHtml(holiday.names[id])}</option>` : "";
    const options = own + subOptions(members.map((m) => m.id).filter((m) => !now.includes(m)), null, next);
    const old = row.thanh_vien[i];
    return `<label><strong>${escapeHtml(short[old] || "Đã xóa")}</strong><select data-slot="${i}">${id in short ? "" : `<option value="${id}" selected>Người đã xóa</option>`}${options}</select></label>`;
  }).join("");
}
$("swap-rows").addEventListener("change", (e) => {
  swapDraft.now[Number(e.target.dataset.slot)] = Number(e.target.value);
  renderSwap();
});
$("swap-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { row, now } = swapDraft;
  const bu = $("swap-makeup").checked;
  const slots = row.thanh_vien.map((old, i) => ({ old, now: now[i], was: row.thay.find((t) => t.thay === old) }));
  const thay = slots.flatMap(({ old, now: id, was }) => {
    if (id === old) return was ? [was] : [];
    const nghi = was ? was.nghi : old; // người bị thay ban đầu, dù đã đổi qua mấy lần
    return id === nghi ? [] : [{ nghi, thay: id, bu: was ? was.bu : bu }];
  });
  try {
    await putItem("phan_nghi_le", { ...row, thanh_vien: now, thay });
    $("swap-dialog").close();
    await renderHoliday();
    toast("Đã đổi người trực.");
  } catch (err) {
    toast(`Chưa lưu được: ${err.message}`, "error");
  }
});

// --- Đợt nghỉ ---
let periodId = null;
function openPeriod(p) {
  periodId = p?.id ?? null;
  $("period-title").textContent = p ? "Sửa đợt nghỉ" : "Thêm đợt nghỉ";
  $("p-from").value = p?.tu || "";
  $("p-to").value = p?.den || "";
  $("p-days").value = p?.so_ngay || "";
  $("p-name").value = p?.ten || "";
  $("period-delete").hidden = !p;
  $("period-problem").textContent = "";
  $("period-dialog").showModal();
}
$("h-add").addEventListener("click", () => openPeriod());
$("h-edit").addEventListener("click", () => openPeriod(holiday.period));
// Tự tính số ngày theo khoảng ngày, sau đó vẫn sửa tay được
["p-from", "p-to"].forEach((id) => $(id).addEventListener("change", () => {
  if (id === "p-from" && $("p-from").value && (!$("p-to").value || $("p-to").value < $("p-from").value)) $("p-to").value = $("p-from").value;
  const [tu, den] = [$("p-from").value, $("p-to").value];
  if (tu && den >= tu) $("p-days").value = Math.round((dayOf(den) - dayOf(tu)) / 86400000) + 1;
}));
$("period-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const [tu, den] = [$("p-from").value, $("p-to").value];
  if (den < tu) { $("period-problem").textContent = "Ngày kết thúc đang trước ngày bắt đầu."; return; }
  const id = await putItem("thoi_gian_nghi", {
    ...(periodId ? { id: periodId } : {}), tu, den, so_ngay: Number($("p-days").value), ten: $("p-name").value.trim()
  });
  $("period-dialog").close();
  if (holidayDraft.pick !== id) resetHolidayDraft();
  holidayDraft.pick = id;
  await renderHoliday();
  toast("Đã lưu đợt nghỉ.");
});
$("period-delete").addEventListener("click", async () => {
  await deleteItem("thoi_gian_nghi", periodId);
  $("period-dialog").close();
  await renderHoliday();
  toast("Đã xóa đợt nghỉ.");
});

// --- Nhóm trực ---
const groupSize = () => Math.min(holiday.members.length, Math.max(1, Math.floor(Number($("group-size").value)) || 1));
function renderSize() {
  const n = holiday.members.length;
  const size = groupSize();
  const count = splitGroups(holiday.members, size).length;
  $("size-presets").innerHTML = [30, 50].map((p) => {
    const k = Math.max(1, Math.round((n * p) / 100));
    return `<button type="button" data-size="${k}" aria-pressed="${k === size}">${p}% (${k} người)</button>`;
  }).join("");
  $("size-note").textContent = n % size
    ? `${n} người không chia hết cho ${size}, nên có ${count} nhóm gối nhau. Sau ${count} đợt thì ai cũng trực ${size * count / n} lần.`
    : `${count} nhóm, không ai trùng. Sau ${count} đợt thì hết một vòng.`;
}
function renderGroups() {
  const { groups, members, index } = holiday;
  const even = new Set(groups.flatMap((g) => g.thanh_vien)).size === groups.flatMap((g) => g.thanh_vien).length;
  $("group-rows").innerHTML = groups.map((g, i) => `
    <div class="group-box ${i === index ? "next" : ""}" style="--i:${i}">
      <strong>Nhóm ${i + 1}</strong>${i === index ? ` <span class="meta">trực lần tới</span>` : ""}
      <div>${g.thanh_vien.map((id, k) => `<select data-group="${i}" data-slot="${k}" aria-label="Nhóm ${i + 1}, người ${k + 1}" ${even ? "" : "disabled"}>${
        members.some((m) => m.id === id) ? "" : `<option selected>Đã xóa</option>`}${
        members.map((m) => `<option value="${m.id}" ${m.id === id ? "selected" : ""}>${escapeHtml(holiday.short[m.id])}</option>`).join("")}</select>`).join("")}</div>
    </div>`).join("");
}
$("h-groups").addEventListener("click", () => {
  $("group-size").value = holiday.groups[0]?.thanh_vien.length || 4;
  renderSize();
  renderGroups();
  $("group-dialog").showModal();
});
$("group-size").addEventListener("input", renderSize);
$("group-size").addEventListener("change", () => { $("group-size").value = groupSize(); renderSize(); });
$("group-dialog").addEventListener("click", async (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  if (btn.dataset.size || btn.dataset.sizeStep) {
    const size = btn.dataset.size ? Number(btn.dataset.size) : groupSize() + Number(btn.dataset.sizeStep);
    $("group-size").value = Math.min(holiday.members.length, Math.max(1, size));
    renderSize();
  }
  if (!btn.dataset.split) return;
  if (holiday.index && !(await askConfirm("Chia lại nhóm?", "Vòng đang chạy dừng ở đây. Ai trực ít hơn sẽ được xếp vào nhóm trước.", "Chia lại"))) return;
  const { members, count } = holiday;
  let ids = members.map((m) => m.id);
  if (btn.dataset.split === "random") {
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
  }
  // Đổi cỡ nhóm giữa chừng vẫn công bằng: người trực ít lần hơn đứng trước
  ids = ids.map((id, i) => ({ id, i })).sort((a, b) => count[a.id] - count[b.id] || a.i - b.i).map((x) => x.id);
  await saveGroups(splitGroups(ids, groupSize()));
  resetHolidayDraft();
  await renderHoliday();
  renderSize();
  renderGroups();
  toast(`Đã chia ${holiday.groups.length} nhóm.`);
});
// Chọn người đang ở nhóm khác thì hai người đổi chỗ cho nhau, nên không bao giờ bị trùng
$("group-rows").addEventListener("change", async (e) => {
  const { group, slot } = e.target.dataset;
  const list = holiday.groups.map((g) => ({ ...g, thanh_vien: [...g.thanh_vien] }));
  const next = Number(e.target.value);
  const old = list[group].thanh_vien[slot];
  for (const g of list) g.thanh_vien = g.thanh_vien.map((id) => (id === next ? old : id));
  list[group].thanh_vien[slot] = next;
  await saveTogether(["cap_truc_le"], (tx) => list.forEach((g) => tx.objectStore("cap_truc_le").put(g)));
  resetHolidayDraft();
  await renderHoliday();
  renderGroups();
});

// --- Xuất bảng ra Word hoặc ảnh ---
let EXPORT_TITLE = "";
let EXPORT_HEAD = ["", ""];
let exporting = null; // bảng đang mở: { ten, file, head, items, title, rows }
document.body.append($("export-dialog")); // để mở được từ mọi tab

const viDate = (ngay) => ngay.split("-").reverse().join("/");
const pickedItems = () => {
  const on = new Set([...$("export-picks").querySelectorAll("input:checked")].map((x) => x.value));
  return exporting.items.filter((_, i) => on.has(String(i)));
};
const exportRows = () => exporting.rows(pickedItems());

function renderExport() {
  EXPORT_TITLE = exporting.title(pickedItems());
  const rows = exportRows();
  $("export-table").innerHTML = `<table><caption>${escapeHtml(EXPORT_TITLE)}</caption>
    <tr>${EXPORT_HEAD.map((h) => `<th>${h}</th>`).join("")}</tr>
    ${rows.map((r) => `<tr><td>${escapeHtml(r.ngay)}</td><td>${r.nguoi.map(escapeHtml).join("<br>")}</td></tr>`).join("")}</table>`;
  ["export-word", "export-image", "export-zalo"].forEach((id) => { $(id).disabled = !rows.length; });
}
function openExport(config) {
  if (!config.items.length) return toast("Chưa phân lần nào nên chưa có gì để xuất.", "error");
  exporting = config;
  EXPORT_HEAD = config.head;
  $("export-title").textContent = config.ten;
  $("export-picks").innerHTML = config.items.map((x, i) =>
    `<label><input type="checkbox" value="${i}" ${x.on ? "checked" : ""} />${escapeHtml(x.label)}</label>`).join("");
  renderExport();
  $("export-dialog").showModal();
}
$("export-picks").addEventListener("change", renderExport);

// Trực lễ
$("h-export").addEventListener("click", () => {
  const today = localDate(new Date());
  const ahead = holiday.rows.filter((r) => r.den >= today);
  const on = new Set((ahead.length ? ahead : holiday.rows.slice(-1)).map((r) => r.id));
  openExport({
    ten: "Bảng trực lễ", file: "phan-truc-le", head: ["Ngày nghỉ lễ", "Danh sách người trực"],
    items: [...holiday.rows].sort((a, b) => a.tu.localeCompare(b.tu))
      .map((r) => ({ r, on: on.has(r.id), label: `${periodText(r)} ${r.ten || ""}` })),
    title: () => "PHÂN CÔNG TRỰC LỄ",
    rows: (items) => items.map(({ r }) => ({
      ngay: periodText(r), nguoi: r.thanh_vien.map((id, i) => `${i + 1}. ${holiday.names[id] || "Người đã xóa"}`)
    }))
  });
});

// Phân việc: chọn sẵn mọi việc của ngày phân gần nhất
$("a-export").addEventListener("click", async () => {
  const [assigns, tasks, members] = await Promise.all(["phan_viec", "cong_viec", "thanh_vien"].map(getAll));
  const name = (id) => members.find((m) => m.id === id)?.ten_thanh_vien || "Người đã xóa";
  const groups = new Map();
  for (const a of assigns) {
    const key = `${a.created_at || ""}__${a.id_cv}`;
    if (!groups.has(key)) {
      const d = new Date(a.created_at || NaN);
      groups.set(key, {
        ngay: isNaN(d) ? "" : viDate(localDate(d)),
        viec: tasks.find((t) => t.id === a.id_cv)?.chi_tiet || "Việc đã xóa", nguoi: []
      });
    }
    groups.get(key).nguoi.push(name(a.id_tv) + (a.thay_cho ? ` (thay ${name(a.thay_cho)})` : ""));
  }
  const list = [...groups.values()].reverse();
  const oneDay = (items) => new Set(items.map((x) => x.ngay)).size === 1 && items[0].ngay;
  openExport({
    ten: "Bảng phân việc", file: "phan-viec", head: ["Công việc", "Người thực hiện"],
    items: list.map((g) => ({ ...g, on: g.ngay === list[0].ngay, label: `${g.ngay} ${g.viec}` })),
    title: (items) => "PHÂN CÔNG CÔNG VIỆC" + (oneDay(items) ? ` NGÀY ${items[0].ngay}` : ""),
    rows: (items) => items.map((x) => ({
      ngay: oneDay(items) || !x.ngay ? x.viec : `${x.viec} (${x.ngay})`,
      nguoi: x.nguoi.map((t, i) => `${i + 1}. ${t}`)
    }))
  });
});

// Trực gác: chọn sẵn đêm phân gần nhất, mỗi ca một dòng
$("g-export").addEventListener("click", async () => {
  const [rows, members] = await Promise.all(["phan_truc_gac", "thanh_vien"].map(getAll));
  const name = (id) => members.find((m) => m.id === id)?.ten_thanh_vien || "Người đã xóa";
  const nights = new Map();
  rows.forEach((r) => nights.set(r.created_at, [...(nights.get(r.created_at) || []), r]));
  openExport({
    ten: "Bảng trực gác", file: "truc-gac", head: ["Ca gác", "Người gác"],
    items: [...nights.values()].reverse().map((ca, i) => ({ ca, on: i === 0, label: `Đêm ${viDate(ca[0].ngay)}` })),
    title: (items) => "PHÂN CÔNG TRỰC GÁC" + (items.length === 1 ? ` ĐÊM ${viDate(items[0].ca[0].ngay)}` : ""),
    rows: (items) => [...items].sort((a, b) => a.ca[0].ngay.localeCompare(b.ca[0].ngay)).flatMap(({ ca }) => ca.map((r) => ({
      ngay: (items.length > 1 ? `Đêm ${viDate(r.ngay)}, ` : "") + slotText(r),
      nguoi: [`${name(r.id_tv1)} - ${name(r.id_tv2)}`]
    })))
  });
});

// Gửi Zalo: điện thoại mở bảng chia sẻ, máy tính chép ảnh để dán vào khung chat
$("export-zalo").addEventListener("click", async () => {
  try {
    const canvas = drawTable(exportRows());
    const png = new Promise((res) => canvas.toBlob(res, "image/png"));
    if (!matchMedia("(pointer: coarse)").matches && window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      $("export-dialog").close();
      toast("Đã chép ảnh. Mở Zalo, chọn nhóm rồi bấm Ctrl+V.");
    } else {
      await giveFile(await png, exportName("png"));
    }
  } catch (err) { toast(`Chưa gửi được: ${err.message}`, "error"); }
});

// Điện thoại thì mở bảng chia sẻ (lưu vào Ảnh, Tệp, gửi Zalo), máy tính thì tải file về
async function giveFile(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if (err.name === "AbortError") return;
    }
  }
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const exportName = (ext) => `${exporting.file}-${localDate(new Date())}.${ext}`;

$("export-word").addEventListener("click", async () => {
  try {
    await giveFile(makeDocx(exportRows()), exportName("docx"));
  } catch (err) { toast(`Chưa xuất được: ${err.message}`, "error"); }
});
$("export-image").addEventListener("click", async () => {
  try {
    const canvas = drawTable(exportRows());
    const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
    await giveFile(blob, exportName("png"));
  } catch (err) { toast(`Chưa xuất được: ${err.message}`, "error"); }
});

function drawTable(rows) {
  const W = 1240, pad = 60, left = 480, line = 50, cell = 28;
  const font = (bold) => `${bold ? "bold " : ""}34px "Times New Roman", Times, serif`;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const wrap = (text, width) => {
    ctx.font = font(false);
    const out = [""];
    for (const word of text.split(" ")) {
      const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width > width && out.at(-1)) out.push(word);
      else out[out.length - 1] = next;
    }
    return out;
  };
  const body = rows.map((r) => {
    const a = wrap(r.ngay, left - 40), b = r.nguoi.flatMap((t) => wrap(t, W - pad * 2 - left - 48));
    return { a, b, h: Math.max(a.length, b.length) * line + cell * 2 };
  });
  const head = line + cell;
  canvas.width = W;
  canvas.height = pad + 80 + head + body.reduce((t, r) => t + r.h, 0) + pad;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, canvas.height);
  ctx.fillStyle = ctx.strokeStyle = "#000";
  ctx.lineWidth = 2;
  ctx.textBaseline = "middle";
  const center = (text, x, y) => { ctx.textAlign = "center"; ctx.fillText(text, x, y); };
  ctx.font = font(true).replace("34px", "42px");
  center(EXPORT_TITLE, W / 2, pad + 24);
  let y = pad + 80;
  const box = (h) => {
    ctx.strokeRect(pad, y, left, h);
    ctx.strokeRect(pad + left, y, W - pad * 2 - left, h);
  };
  box(head);
  ctx.font = font(true);
  center(EXPORT_HEAD[0], pad + left / 2, y + head / 2);
  center(EXPORT_HEAD[1], pad + left + (W - pad * 2 - left) / 2, y + head / 2);
  y += head;
  ctx.font = font(false);
  for (const r of body) {
    box(r.h);
    r.a.forEach((t, i) => center(t, pad + left / 2, y + r.h / 2 + (i - (r.a.length - 1) / 2) * line));
    ctx.textAlign = "left";
    r.b.forEach((t, i) => ctx.fillText(t, pad + left + 24, y + r.h / 2 + (i - (r.b.length - 1) / 2) * line));
    y += r.h;
  }
  return canvas;
}

function makeDocx(rows) {
  const para = (text, { bold, center, size = 28 } = {}) => `<w:p><w:pPr><w:spacing w:before="40" w:after="40"/>${center ? '<w:jc w:val="center"/>' : ""}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${bold ? "<w:b/>" : ""}<w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${escapeHtml(text)}</w:t></w:r></w:p>`;
  const cell = (width, content) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${content}</w:tc>`;
  const row = (a, b, head) => `<w:tr><w:trPr><w:cantSplit/>${head ? "<w:tblHeader/>" : ""}</w:trPr>${cell(3700, a)}${cell(5300, b)}</w:tr>`;
  const borders = ["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="single" w:sz="6" w:space="0" w:color="000000"/>`).join("");
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const table = `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="3700"/><w:gridCol w:w="5300"/></w:tblGrid>`
    + row(para(EXPORT_HEAD[0], { bold: true, center: true }), para(EXPORT_HEAD[1], { bold: true, center: true }), true)
    + rows.map((r) => row(para(r.ngay, { center: true }), r.nguoi.map((t) => para(t)).join(""))).join("") + "</w:tbl>";
  return zipFiles({
    "[Content_Types].xml": `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    "_rels/.rels": `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/document.xml": `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${para(EXPORT_TITLE, { bold: true, center: true, size: 32 })}${para("")}${table}${para("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`
  }, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
}

// File .docx là một file zip. Ghi không nén nên không cần thêm thư viện, dùng được khi mất mạng
function zipFiles(files, type) {
  const crc32 = (data) => {
    let c = -1;
    for (const b of data) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
    return ~c >>> 0;
  };
  const le = (...pairs) => new Uint8Array(pairs.flatMap(([v, n]) => Array.from({ length: n }, (_, i) => Math.floor(v / 256 ** i) % 256)));
  const body = [], list = [];
  let at = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = new TextEncoder().encode(path), data = new TextEncoder().encode(text);
    // phiên bản, cờ, không nén, giờ, ngày (01/01/2026), crc, cỡ nén, cỡ gốc, độ dài tên, phần thêm
    const info = [[20, 2], [2048, 2], [0, 2], [0, 2], [23585, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    body.push(le([0x04034b50, 4], ...info), name, data);
    list.push(le([0x02014b50, 4], [20, 2], ...info, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), name);
    at += 30 + name.length + data.length;
  }
  const size = list.reduce((t, x) => t + x.length, 0), n = Object.keys(files).length;
  return new Blob([...body, ...list, le([0x06054b50, 4], [0, 2], [0, 2], [n, 2], [n, 2], [size, 4], [at, 4], [0, 2])], { type });
}

async function refreshAll() {
  await seedGuard();
  await seedHoliday();
  await Promise.all([renderMembers(), renderTasks(), renderAssignments(), renderGuard(), renderDuty(), renderHoliday()]);
}



(async function init() {
  db = await openDB();
  await seedIfEmpty();
  await refreshAll();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
})();