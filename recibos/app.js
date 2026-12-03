/* ==========================================================================
   GERADOR DE RECIBOS · GIFFÚ
   Geração de PDF vetorial A4 com fonte Outfit embutida via jsPDF
   ========================================================================== */

(() => {
  const BENEF_STORAGE_KEY = 'giffu_recibo_beneficiario_v1';

  const state = {
    issueDate: '',
    generationDate: '',
    payer: {
      name: '',
      docType: 'CNPJ',
      doc: '',
      phone: '',
    },
    benef: {
      name: '',
      docType: 'CPF',
      doc: '',
      phone: '',
      city: '',
      uf: '',
    },
    items: [
      { id: cryptoId(), description: '', value: '' },
    ],
  };

  // Cache for Outfit TTF fonts (base64)
  let outfitFontCache = null;

  // DOM Elements
  const els = {
    issueDate: document.getElementById('issue-date'),
    generationDate: document.getElementById('generation-date'),
    payerName: document.getElementById('payer-name'),
    payerDoc: document.getElementById('payer-doc'),
    payerPhone: document.getElementById('payer-phone'),
    benefName: document.getElementById('benef-name'),
    benefDoc: document.getElementById('benef-doc'),
    benefPhone: document.getElementById('benef-phone'),
    benefCity: document.getElementById('benef-city'),
    benefUf: document.getElementById('benef-uf'),
    itemsList: document.getElementById('items-list'),
    formTotal: document.getElementById('form-total'),
    filenamePreview: document.getElementById('filename-preview'),

    // Preview
    pvIssueDate: document.getElementById('pv-issue-date'),
    pvPayerName: document.getElementById('pv-payer-name'),
    pvPayerDocRow: document.getElementById('pv-payer-doc-row'),
    pvPayerDocLabel: document.getElementById('pv-payer-doc-label'),
    pvPayerDoc: document.getElementById('pv-payer-doc'),
    pvPayerPhoneRow: document.getElementById('pv-payer-phone-row'),
    pvPayerPhone: document.getElementById('pv-payer-phone'),

    pvBenefName: document.getElementById('pv-benef-name'),
    pvBenefDocRow: document.getElementById('pv-benef-doc-row'),
    pvBenefDocLabel: document.getElementById('pv-benef-doc-label'),
    pvBenefDoc: document.getElementById('pv-benef-doc'),
    pvBenefPhoneRow: document.getElementById('pv-benef-phone-row'),
    pvBenefPhone: document.getElementById('pv-benef-phone'),
    pvBenefCityRow: document.getElementById('pv-benef-city-row'),
    pvBenefCity: document.getElementById('pv-benef-city'),

    pvItems: document.getElementById('pv-items'),
    pvTotal: document.getElementById('pv-total'),
    pvDeclaration: document.getElementById('pv-declaration'),
    pvSignature: document.getElementById('pv-signature'),

    // Actions
    btnAddItem: document.getElementById('btn-add-item'),
    btnSaveBenef: document.getElementById('btn-save-beneficiary'),
    btnReset: document.getElementById('btn-reset'),
    btnPrint: document.getElementById('btn-print'),
    btnDownload: document.getElementById('btn-download'),
    btnDownloadMobile: document.getElementById('btn-download-mobile'),
    btnTheme: document.getElementById('btn-theme'),
    toast: document.getElementById('toast'),
  };

  function cryptoId() {
    return Math.random().toString(36).slice(2, 10);
  }

  function todayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatDateBR(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  function formatCPF(raw) {
    const digits = raw.replace(/\D/g, '').slice(0, 11);
    return digits
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2');
  }

  function formatCNPJ(raw) {
    const digits = raw.replace(/\D/g, '').slice(0, 14);
    return digits
      .replace(/^(\d{2})(\d)/, '$1.$2')
      .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1/$2')
      .replace(/(\d{4})(\d)/, '$1-$2');
  }

  function formatDocument(raw, type) {
    return type === 'CNPJ' ? formatCNPJ(raw) : formatCPF(raw);
  }

  function formatPhone(raw) {
    const digits = raw.replace(/\D/g, '').slice(0, 11);
    if (!digits) return '';
    if (digits.length <= 2) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) {
      return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    }
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }

  function parseCurrency(str) {
    if (!str) return 0;
    const cleaned = String(str).replace(/[^\d.,]/g, '').trim();
    if (!cleaned) return 0;

    // Handle Brazilian (1.250,50) or US (1250.50) formats cleanly
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    let normalized = cleaned;

    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else if (lastDot > lastComma) {
      const decimals = cleaned.length - lastDot - 1;
      if (decimals === 3 && lastComma === -1) {
        normalized = cleaned.replace(/\./g, '');
      } else {
        normalized = cleaned.replace(/,/g, '');
      }
    }

    const num = parseFloat(normalized);
    return Number.isFinite(num) ? num : 0;
  }

  function formatBRL(num) {
    const safe = Number.isFinite(num) ? num : 0;
    return safe.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    });
  }

  function formatInputCurrencyDisplay(num) {
    if (!Number.isFinite(num) || num === 0) return '';
    return num.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function getTotal() {
    return state.items.reduce((sum, item) => sum + parseCurrency(item.value), 0);
  }

  function buildFilename() {
    const datePart = state.issueDate
      ? state.issueDate.replace(/-/g, '').slice(2)
      : todayISO().replace(/-/g, '').slice(2);

    const rawPayer = state.payer.name
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s-]/g, '')
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .join('-');

    if (rawPayer) {
      return `${datePart}-${rawPayer}-Recibo.pdf`;
    }
    return `${datePart}-Recibo.pdf`;
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      els.toast.classList.remove('show');
    }, 2600);
  }

  // ==========================================================================
  // RENDERING (ITEMS & PREVIEW)
  // ==========================================================================

  function renderItemInputs() {
    els.itemsList.innerHTML = '';

    state.items.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'item-row';

      const descInput = document.createElement('input');
      descInput.type = 'text';
      descInput.placeholder = `Descrição do serviço ${index + 1}`;
      descInput.value = item.description;
      descInput.addEventListener('input', (e) => {
        item.description = e.target.value;
        renderPreview();
      });

      const valInput = document.createElement('input');
      valInput.type = 'text';
      valInput.className = 'item-value';
      valInput.inputMode = 'decimal';
      valInput.placeholder = '0,00';
      valInput.value = item.value;
      valInput.addEventListener('input', (e) => {
        item.value = e.target.value;
        renderPreview();
      });
      valInput.addEventListener('blur', (e) => {
        const parsed = parseCurrency(e.target.value);
        if (parsed > 0) {
          item.value = formatInputCurrencyDisplay(parsed);
          e.target.value = item.value;
          renderPreview();
        }
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'item-remove';
      removeBtn.title = 'Remover item';
      removeBtn.disabled = state.items.length === 1;
      removeBtn.innerHTML = '<i class="fas fa-trash-can"></i>';
      removeBtn.addEventListener('click', () => {
        if (state.items.length > 1) {
          state.items = state.items.filter((i) => i.id !== item.id);
          renderItemInputs();
          renderPreview();
        }
      });

      row.append(descInput, valInput, removeBtn);
      els.itemsList.appendChild(row);
    });
  }

  function formatCityUF() {
    const city = state.benef.city.trim();
    const uf = state.benef.uf.trim();
    if (city && uf) return `${city}, ${uf}`;
    return city || uf;
  }

  function renderPreview() {
    const issueBR = formatDateBR(state.issueDate);
    const genBR = formatDateBR(state.generationDate || state.issueDate || todayISO());

    els.pvIssueDate.textContent = issueBR;

    // Payer
    els.pvPayerName.textContent = state.payer.name.trim() || '—';
    els.pvPayerDocLabel.textContent = state.payer.docType;
    els.pvPayerDoc.textContent = state.payer.doc.trim() || '—';

    if (state.payer.phone.trim()) {
      els.pvPayerPhoneRow.classList.remove('hidden');
      els.pvPayerPhone.textContent = state.payer.phone.trim();
    } else {
      els.pvPayerPhoneRow.classList.add('hidden');
    }

    // Beneficiary
    els.pvBenefName.textContent = state.benef.name.trim() || '—';
    els.pvBenefDocLabel.textContent = state.benef.docType;
    els.pvBenefDoc.textContent = state.benef.doc.trim() || '—';

    if (state.benef.phone.trim()) {
      els.pvBenefPhoneRow.classList.remove('hidden');
      els.pvBenefPhone.textContent = state.benef.phone.trim();
    } else {
      els.pvBenefPhoneRow.classList.add('hidden');
    }

    const cityUf = formatCityUF();
    if (cityUf) {
      els.pvBenefCityRow.classList.remove('hidden');
      els.pvBenefCity.textContent = cityUf;
    } else {
      els.pvBenefCityRow.classList.add('hidden');
    }

    // Items
    els.pvItems.innerHTML = '';
    const filledItems = state.items.filter(
      (i) => i.description.trim() || parseCurrency(i.value) > 0
    );
    const itemsToShow = filledItems.length ? filledItems : state.items;

    itemsToShow.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'rc-row';

      const desc = document.createElement('span');
      desc.className = 'rc-item-desc';
      desc.textContent = item.description.trim() || 'Descrição do serviço/produto';

      const val = document.createElement('span');
      val.className = 'rc-item-val';
      val.textContent = formatBRL(parseCurrency(item.value));

      row.append(desc, val);
      els.pvItems.appendChild(row);
    });

    // Total
    const totalFormatted = formatBRL(getTotal());
    els.formTotal.textContent = totalFormatted;
    els.pvTotal.textContent = totalFormatted;

    // Declaration (clean, without any Cobre Fácil mention)
    els.pvDeclaration.textContent =
      `Este recibo foi gerado em ${genBR} e serve como comprovante do pagamento realizado e recebido, ` +
      `não restando mais nada em aberto, referente ao que está descrito no documento.`;

    // Signature
    const bName = state.benef.name.trim();
    const bDoc = state.benef.doc.trim();
    if (bName && bDoc) {
      els.pvSignature.textContent = `${bName} - ${bDoc}`;
    } else if (bName) {
      els.pvSignature.textContent = bName;
    } else {
      els.pvSignature.textContent = 'Assinatura do beneficiário';
    }

    // Filename preview
    els.filenamePreview.textContent = buildFilename();
  }

  // ==========================================================================
  // DOCUMENT TYPE TOGGLES (CPF / CNPJ)
  // ==========================================================================

  function setDocType(target, type) {
    const group = target === 'payer' ? state.payer : state.benef;
    const input = target === 'payer' ? els.payerDoc : els.benefDoc;

    group.docType = type;
    group.doc = formatDocument(group.doc, type);
    input.value = group.doc;
    input.placeholder = type === 'CNPJ' ? '00.000.000/0000-00' : '000.000.000-00';
    input.maxLength = type === 'CNPJ' ? 18 : 14;

    document.querySelectorAll(`.seg-btn[data-target="${target}"]`).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.type === type);
    });

    renderPreview();
  }

  // ==========================================================================
  // LOCALSTORAGE FOR BENEFICIARY DEFAULTS
  // ==========================================================================

  function loadSavedBeneficiary() {
    try {
      const raw = localStorage.getItem(BENEF_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.name) {
        state.benef.name = saved.name;
        els.benefName.value = saved.name;
      }
      if (saved.docType === 'CPF' || saved.docType === 'CNPJ') {
        state.benef.docType = saved.docType;
      }
      if (saved.doc) {
        state.benef.doc = formatDocument(saved.doc, state.benef.docType);
        els.benefDoc.value = state.benef.doc;
      }
      if (saved.phone) {
        state.benef.phone = formatPhone(saved.phone);
        els.benefPhone.value = state.benef.phone;
      }
      if (saved.city) {
        state.benef.city = saved.city;
        els.benefCity.value = saved.city;
      }
      if (saved.uf) {
        state.benef.uf = saved.uf;
        els.benefUf.value = saved.uf;
      }
      setDocType('benef', state.benef.docType);
    } catch (_) {
      // Ignore storage errors
    }
  }

  function saveBeneficiary() {
    try {
      localStorage.setItem(BENEF_STORAGE_KEY, JSON.stringify(state.benef));
      showToast('Dados do beneficiário salvos neste navegador.');
    } catch (_) {
      showToast('Não foi possível salvar no navegador.');
    }
  }

  // ==========================================================================
  // PDF GENERATION (jsPDF + EMBEDDED OUTFIT TTF)
  // ==========================================================================

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  async function loadOutfitFonts() {
    if (outfitFontCache) return outfitFontCache;

    const files = [
      { key: 'normal', path: './fonts/Outfit-Regular.ttf', vfsName: 'Outfit-Regular.ttf' },
      { key: 'medium', path: './fonts/Outfit-Medium.ttf', vfsName: 'Outfit-Medium.ttf' },
      { key: 'semibold', path: './fonts/Outfit-SemiBold.ttf', vfsName: 'Outfit-SemiBold.ttf' },
      { key: 'bold', path: './fonts/Outfit-Bold.ttf', vfsName: 'Outfit-Bold.ttf' },
    ];

    const loaded = await Promise.all(
      files.map(async (f) => {
        const res = await fetch(f.path);
        if (!res.ok) throw new Error(`Falha ao carregar fonte ${f.vfsName}`);
        const buf = await res.arrayBuffer();
        return { ...f, base64: arrayBufferToBase64(buf) };
      })
    );

    outfitFontCache = loaded;
    return loaded;
  }

  async function generatePDF() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      showToast('Biblioteca de PDF indisponível. Abrindo impressão...');
      window.print();
      return;
    }

    const buttons = [els.btnDownload, els.btnDownloadMobile];
    buttons.forEach((b) => {
      if (b) b.disabled = true;
    });

    try {
      const fonts = await loadOutfitFonts();
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      fonts.forEach((f) => {
        doc.addFileToVFS(f.vfsName, f.base64);
        doc.addFont(f.vfsName, 'Outfit', f.key);
      });

      const pageW = 210;
      const pageH = 297;
      const marginX = 20;
      const contentW = pageW - marginX * 2;
      const bottomLimit = pageH - 22;

      let y = 26;

      const ensureSpace = (neededMm) => {
        if (y + neededMm > bottomLimit) {
          doc.addPage();
          y = 24;
        }
      };

      const drawSectionTitle = (title) => {
        ensureSpace(16);
        doc.setFont('Outfit', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(17, 17, 17);
        doc.text(title, marginX, y);
        y += 6.5;
      };

      const drawKeyValueRow = (label, value) => {
        const safeVal = value && value.trim() ? value.trim() : '—';
        doc.setFont('Outfit', 'normal');
        doc.setFontSize(10.5);

        const maxValWidth = contentW - 42;
        const valLines = doc.splitTextToSize(safeVal, maxValWidth);
        const rowHeight = Math.max(valLines.length * 4.8, 5.2);

        ensureSpace(rowHeight + 3);

        doc.setTextColor(31, 41, 55);
        doc.text(label, marginX, y);

        doc.setTextColor(17, 17, 17);
        valLines.forEach((line, idx) => {
          doc.text(line, pageW - marginX, y + idx * 4.8, { align: 'right' });
        });

        y += rowHeight + 1.6;
      };

      // 1. Title
      doc.setFont('Outfit', 'bold');
      doc.setFontSize(20);
      doc.setTextColor(17, 17, 17);
      doc.text('Recibo de Pagamento', marginX, y);
      y += 15;

      // 2. Dados do recibo
      drawSectionTitle('Dados do recibo');
      drawKeyValueRow('Data de emissão', formatDateBR(state.issueDate));
      y += 6;

      // 3. Dados do pagador
      drawSectionTitle('Dados do pagador');
      drawKeyValueRow('Nome', state.payer.name);
      drawKeyValueRow(state.payer.docType, state.payer.doc);
      if (state.payer.phone.trim()) {
        drawKeyValueRow('Celular', state.payer.phone);
      }
      y += 6;

      // 4. Dados do beneficiário
      drawSectionTitle('Dados do beneficiário');
      drawKeyValueRow('Nome', state.benef.name);
      drawKeyValueRow(state.benef.docType, state.benef.doc);
      if (state.benef.phone.trim()) {
        drawKeyValueRow('Celular', state.benef.phone);
      }
      const cityUf = formatCityUF();
      if (cityUf) {
        drawKeyValueRow('Cidade/UF', cityUf);
      }
      y += 6;

      // 5. Serviço/Produto
      drawSectionTitle('Serviço/Produto');
      doc.setFont('Outfit', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(17, 17, 17);
      doc.text('Descrição', marginX, y);
      y += 6.2;

      const filledItems = state.items.filter(
        (i) => i.description.trim() || parseCurrency(i.value) > 0
      );
      const itemsToRender = filledItems.length ? filledItems : state.items;

      itemsToRender.forEach((item) => {
        const descText = item.description.trim() || 'Descrição do serviço/produto';
        const valText = formatBRL(parseCurrency(item.value));

        doc.setFont('Outfit', 'normal');
        doc.setFontSize(10.5);

        const maxDescWidth = contentW - 36;
        const descLines = doc.splitTextToSize(descText, maxDescWidth);
        const rowHeight = Math.max(descLines.length * 4.8, 5.2);

        ensureSpace(rowHeight + 3);

        doc.setTextColor(31, 41, 55);
        descLines.forEach((line, idx) => {
          doc.text(line, marginX, y + idx * 4.8);
        });

        doc.setTextColor(17, 17, 17);
        doc.text(valText, pageW - marginX, y, { align: 'right' });

        y += rowHeight + 1.6;
      });

      // Valor total
      y += 5;
      ensureSpace(12);
      const totalStr = formatBRL(getTotal());
      doc.setFontSize(11.5);

      doc.setFont('Outfit', 'normal');
      const totalValWidth = doc.getTextWidth(totalStr);

      doc.setFont('Outfit', 'bold');
      doc.setTextColor(17, 17, 17);
      doc.text('Valor total: ', pageW - marginX - totalValWidth, y, { align: 'right' });

      doc.setFont('Outfit', 'normal');
      doc.text(totalStr, pageW - marginX, y, { align: 'right' });

      // 6. Declaração
      y += 18;
      const genBR = formatDateBR(state.generationDate || state.issueDate || todayISO());
      const declaration =
        `Este recibo foi gerado em ${genBR} e serve como comprovante do pagamento realizado e recebido, ` +
        `não restando mais nada em aberto, referente ao que está descrito no documento.`;

      doc.setFont('Outfit', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(31, 41, 55);
      const declLines = doc.splitTextToSize(declaration, 146);

      const disclaimer =
        'Documento gerado de forma independente, sendo de total responsabilidade das partes envolvidas ' +
        'a conferência dos dados, valores e declarações nele contidas.';
      doc.setFontSize(9);
      const discLines = doc.splitTextToSize(disclaimer, 146);

      ensureSpace(declLines.length * 5 + discLines.length * 4.5 + 36);

      doc.setFontSize(10);
      doc.setTextColor(31, 41, 55);
      declLines.forEach((line, idx) => {
        doc.text(line, pageW / 2, y + idx * 5, { align: 'center' });
      });

      y += declLines.length * 5 + 5;
      doc.setFontSize(9);
      doc.setTextColor(75, 85, 99);
      discLines.forEach((line, idx) => {
        doc.text(line, pageW / 2, y + idx * 4.5, { align: 'center' });
      });

      // 7. Assinatura
      y += discLines.length * 4.5 + 22;
      ensureSpace(16);

      const sigLineW = 70;
      doc.setDrawColor(209, 213, 219);
      doc.setLineWidth(0.32);
      doc.line((pageW - sigLineW) / 2, y, (pageW + sigLineW) / 2, y);

      y += 5.5;
      const bName = state.benef.name.trim();
      const bDoc = state.benef.doc.trim();
      const sigText = bName && bDoc ? `${bName} - ${bDoc}` : bName || 'Assinatura do beneficiário';

      doc.setFont('Outfit', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(17, 17, 17);
      doc.text(sigText, pageW / 2, y, { align: 'center' });

      // Save PDF
      const filename = buildFilename();
      doc.save(filename);
      showToast(`PDF gerado: ${filename}`);
    } catch (err) {
      console.error('Erro ao gerar PDF:', err);
      showToast('Erro ao gerar PDF direto. Abrindo janela de impressão...');
      window.print();
    } finally {
      buttons.forEach((b) => {
        if (b) b.disabled = false;
      });
    }
  }

  // ==========================================================================
  // THEME TOGGLE
  // ==========================================================================

  function syncThemeIcon() {
    const isLight = document.documentElement.classList.contains('light-mode');
    els.btnTheme.innerHTML = isLight
      ? '<i class="fas fa-moon"></i>'
      : '<i class="fas fa-sun"></i>';
  }

  function toggleTheme() {
    const isLight = document.documentElement.classList.toggle('light-mode');
    try {
      localStorage.setItem('giffu_theme', isLight ? 'light' : 'dark');
    } catch (_) {}
    syncThemeIcon();
  }

  // ==========================================================================
  // RESET
  // ==========================================================================

  function resetForm() {
    const today = todayISO();
    state.issueDate = today;
    state.generationDate = today;
    state.payer = { name: '', docType: 'CNPJ', doc: '', phone: '' };
    state.items = [{ id: cryptoId(), description: '', value: '' }];

    els.issueDate.value = today;
    els.generationDate.value = today;
    els.payerName.value = '';
    els.payerDoc.value = '';
    els.payerPhone.value = '';
    setDocType('payer', 'CNPJ');

    renderItemInputs();
    renderPreview();
    showToast('Campos do pagador e itens limpos.');
  }

  // ==========================================================================
  // INIT & EVENTS
  // ==========================================================================

  function bindEvents() {
    els.issueDate.addEventListener('input', (e) => {
      state.issueDate = e.target.value;
      renderPreview();
    });

    els.generationDate.addEventListener('input', (e) => {
      state.generationDate = e.target.value;
      renderPreview();
    });

    els.payerName.addEventListener('input', (e) => {
      state.payer.name = e.target.value;
      renderPreview();
    });

    els.payerDoc.addEventListener('input', (e) => {
      const formatted = formatDocument(e.target.value, state.payer.docType);
      state.payer.doc = formatted;
      e.target.value = formatted;
      renderPreview();
    });

    els.payerPhone.addEventListener('input', (e) => {
      const formatted = formatPhone(e.target.value);
      state.payer.phone = formatted;
      e.target.value = formatted;
      renderPreview();
    });

    els.benefName.addEventListener('input', (e) => {
      state.benef.name = e.target.value;
      renderPreview();
    });

    els.benefDoc.addEventListener('input', (e) => {
      const formatted = formatDocument(e.target.value, state.benef.docType);
      state.benef.doc = formatted;
      e.target.value = formatted;
      renderPreview();
    });

    els.benefPhone.addEventListener('input', (e) => {
      const formatted = formatPhone(e.target.value);
      state.benef.phone = formatted;
      e.target.value = formatted;
      renderPreview();
    });

    els.benefCity.addEventListener('input', (e) => {
      state.benef.city = e.target.value;
      renderPreview();
    });

    els.benefUf.addEventListener('change', (e) => {
      state.benef.uf = e.target.value;
      renderPreview();
    });

    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setDocType(btn.dataset.target, btn.dataset.type);
      });
    });

    els.btnAddItem.addEventListener('click', () => {
      state.items.push({ id: cryptoId(), description: '', value: '' });
      renderItemInputs();
      renderPreview();
      const inputs = els.itemsList.querySelectorAll('.item-row:last-child input');
      if (inputs[0]) inputs[0].focus();
    });

    els.btnSaveBenef.addEventListener('click', saveBeneficiary);
    els.btnReset.addEventListener('click', resetForm);
    els.btnPrint.addEventListener('click', () => window.print());
    els.btnDownload.addEventListener('click', generatePDF);
    els.btnDownloadMobile.addEventListener('click', generatePDF);
    els.btnTheme.addEventListener('click', toggleTheme);
  }

  function init() {
    const today = todayISO();
    state.issueDate = today;
    state.generationDate = today;
    els.issueDate.value = today;
    els.generationDate.value = today;

    syncThemeIcon();
    loadSavedBeneficiary();
    renderItemInputs();
    renderPreview();
    bindEvents();
  }

  init();
})();
