import React, { useState, useRef } from 'react';
import { FiberProduct } from '../types';
import { useContent } from '../context/ContentContext';
import { validateProduct } from '../lib/contentBackup';
import { uploadFileToSupabaseStorage } from '../lib/supabaseSync';
import { ImagePickerModal } from './ImagePickerModal';

const fields = {
  name: 'Tên sản phẩm',
  series: 'Dòng sản phẩm',
  subtitle: 'Tiêu đề phụ',
  description: 'Mô tả',
  tensileStrength: 'Cường độ kéo (kèm đơn vị)',
  aspectRatio: 'Tỷ lệ L/D',
  primaryApplication: 'Ứng dụng chính',
  fiberCountPerKg: 'Số sợi/kg',
  geometry: 'Hình dạng',
  diameter: 'Đường kính',
  length: 'Chiều dài',
  coating: 'Lớp phủ',
  image: 'Đường dẫn ảnh',
  tdsUrl: 'Đường dẫn PDF Technical Datasheet (tùy chọn)'
} as const;
const lists = {
  tensileClasses: 'Các cấp cường độ',
  standardCodes: 'Mã tiêu chuẩn',
  codes: 'Mã khác',
  applications: 'Các ứng dụng',
  standards: 'Tiêu chuẩn'
} as const;

export function AdminProductsSection() {
  const { products, productsReady, productError, saveProducts } = useContent();
  const [draft, setDraft] = useState<FiberProduct | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [message, setMessage] = useState('');
  const [picker, setPicker] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    setMessage('');
    try {
      const cleaned: FiberProduct = {
        ...draft,
        tdsUrl: draft.tdsUrl?.trim() || undefined
      };
      validateProduct(cleaned);
      await saveProducts(
        products.some(p => p.id === cleaned.id)
          ? products.map(p => (p.id === cleaned.id ? cleaned : p))
          : [...products, cleaned]
      );
      setDraft(null);
      setMessage('Đã lưu và kiểm tra trên Supabase. Trang chủ và Products dùng cùng dữ liệu này.');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (product: FiberProduct) => {
    if (products.length <= 1) {
      setMessage('Phải giữ lại ít nhất 1 sản phẩm trên website.');
      return;
    }
    if (!window.confirm(`Xóa sản phẩm "${product.name}"? Thay đổi sẽ được lưu ngay lên Supabase.`)) return;
    setBusy(true);
    setMessage('');
    try {
      await saveProducts(products.filter(p => p.id !== product.id));
      if (draft?.id === product.id) setDraft(null);
      setMessage(`Đã xóa sản phẩm "${product.name}" và cập nhật lên Supabase.`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !draft) return;
    setUploadingPdf(true);
    setMessage('');
    try {
      const result = await uploadFileToSupabaseStorage(file, 'media', 'products');
      if (!result?.publicUrl) throw new Error('Không tải được file PDF lên Supabase Storage.');
      setDraft({ ...draft, tdsUrl: result.publicUrl });
      setMessage(`Đã tải lên PDF "${file.name}". Nhấn "Lưu sản phẩm" để áp dụng.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Tải PDF thất bại.');
    } finally {
      setUploadingPdf(false);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  };

  return (
    <section className="bg-white rounded-3xl p-6 space-y-5 border border-slate-200">
      <h2 className="text-2xl font-bold">Products — Quản lý sản phẩm</h2>
      <p>Ảnh và thông số dùng chung cho trang chủ và trang Products. Giữ nguyên đơn vị anh nhập.</p>
      {!productsReady && <p role="alert">{productError || 'Đang tải sản phẩm…'}</p>}
      {message && <p role="status" className="p-3 bg-slate-100 rounded-xl">{message}</p>}
      {!draft && (
        <>
          <button
            disabled={!productsReady || busy}
            className="bg-[#00356a] text-white rounded-xl px-4 py-2 disabled:opacity-50"
            onClick={() =>
              setDraft({
                ...structuredClone(products[0]),
                id: `product-${crypto.randomUUID()}`,
                name: 'Sản phẩm mới',
                image: '',
                tdsUrl: ''
              })
            }
          >
            Thêm sản phẩm
          </button>
          <div className="grid md:grid-cols-3 gap-4">
            {products.map(p => (
              <article key={p.id} className="border rounded-2xl p-4 space-y-3">
                {p.image && <img src={p.image} alt={p.name} className="h-32 w-full object-contain" />}
                <h3 className="font-bold">{p.name}</h3>
                <p>{p.tensileStrength} · {p.length}</p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    disabled={!productsReady || busy}
                    className="underline cursor-pointer"
                    onClick={() => {
                      setDraft(structuredClone(p));
                      setMessage('');
                    }}
                  >
                    Chỉnh sửa {p.name}
                  </button>
                  <button
                    type="button"
                    disabled={!productsReady || busy || products.length <= 1}
                    title={products.length <= 1 ? 'Phải giữ lại ít nhất 1 sản phẩm' : `Xóa ${p.name}`}
                    className="text-rose-600 text-sm font-semibold underline disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    onClick={() => void handleDelete(p)}
                  >
                    Xóa
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      {draft && (
        <form onSubmit={submit} className="space-y-4">
          <fieldset disabled={busy || uploadingPdf} className="grid md:grid-cols-2 gap-4 disabled:opacity-60">
            {Object.entries(fields).map(([key, label]) => (
              <label key={key} className="block text-sm font-medium">
                {label}
                <textarea
                  rows={key === 'description' ? 4 : 2}
                  required={key === 'name'}
                  className="block border rounded-lg p-2 w-full mt-1"
                  value={String(draft[key as keyof FiberProduct] || '')}
                  onChange={e => setDraft({ ...draft, [key]: e.target.value })}
                />
              </label>
            ))}
            <div className="space-y-2">
              {draft.image && <img src={draft.image} alt="Ảnh sản phẩm đang chỉnh" className="h-40 object-contain" />}
              <div className="flex flex-wrap gap-4 items-center">
                <button type="button" className="underline cursor-pointer" onClick={() => setPicker(true)}>
                  Chọn / tải ảnh
                </button>
                <button
                  type="button"
                  disabled={uploadingPdf}
                  className="underline text-[#006e21] font-semibold cursor-pointer disabled:opacity-50"
                  onClick={() => pdfInputRef.current?.click()}
                >
                  {uploadingPdf ? 'Đang tải PDF…' : 'Tải lên file PDF TDS'}
                </button>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={handleUploadPdf}
                />
              </div>
            </div>
            {Object.entries(lists).map(([key, label]) => (
              <label key={key} className="text-sm font-medium">
                {label} (mỗi dòng một mục)
                <textarea
                  className="block border rounded-lg p-2 w-full mt-1"
                  rows={3}
                  value={(draft[key as keyof typeof lists] || []).join('\n')}
                  onChange={e => setDraft({ ...draft, [key]: e.target.value.split('\n') })}
                />
              </label>
            ))}
            {(['keyMetric1', 'keyMetric2'] as const).map((key, i) => (
              <div key={key}>
                <label className="block">
                  Nhãn chỉ số {i + 1}
                  <input
                    className="border rounded p-2 w-full"
                    value={draft[key].label}
                    onChange={e => setDraft({ ...draft, [key]: { ...draft[key], label: e.target.value } })}
                  />
                </label>
                <label className="block">
                  Giá trị chỉ số {i + 1}
                  <input
                    className="border rounded p-2 w-full"
                    value={draft[key].value}
                    onChange={e => setDraft({ ...draft, [key]: { ...draft[key], value: e.target.value } })}
                  />
                </label>
              </div>
            ))}
          </fieldset>
          <button
            disabled={busy || uploadingPdf || !productsReady}
            type="submit"
            className="bg-[#006e21] text-white px-5 py-3 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Đang lưu…' : 'Lưu sản phẩm'}
          </button>
          <button type="button" disabled={busy || uploadingPdf} className="ml-4 underline cursor-pointer" onClick={() => setDraft(null)}>
            Hủy
          </button>
        </form>
      )}
      {picker && draft && (
        <ImagePickerModal
          isOpen
          onClose={() => setPicker(false)}
          currentSelectedUrl={draft.image}
          onSelectImage={image => {
            setDraft({ ...draft, image });
            setPicker(false);
          }}
        />
      )}
    </section>
  );
}
