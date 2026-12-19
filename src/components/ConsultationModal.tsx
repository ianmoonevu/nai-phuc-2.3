import React, { useState, useEffect, useRef } from 'react';
import { X, CheckCircle2, ShieldCheck, Upload, Send, AlertCircle, Paperclip } from 'lucide-react';
import { useData } from '../context/DataContext';
import { uploadClientDrawingToSupabase } from '../lib/supabaseSync';
import { checkFormGuard, recordFormSubmit } from '../lib/formGuard';

interface ConsultationModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTopic?: string;
}

export const ConsultationModal: React.FC<ConsultationModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { addConsultationRequest, branding } = useData();
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [honeypot, setHoneypot] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    firm: '',
    email: '',
    phone: '',
    projectType: 'Industrial Flooring',
    slabArea: '',
    targetDate: '',
    notes: '',
  });

  const contactPhone = branding.hotlinePhone || '0916 576 156';
  const contactEmail = branding.contactEmail || 'engineering@hoki-fiber.com';

  // Lock body scroll when modal is active
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const resetForm = () => {
    setSubmitted(false);
    setErrorMessage(null);
    setAttachmentFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setFormData({
      name: '',
      firm: '',
      email: '',
      phone: '',
      projectType: 'Industrial Flooring',
      slabArea: '',
      targetDate: '',
      notes: '',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage(null);

    const guard = checkFormGuard('consultation_modal', honeypot);
    if (!guard.allowed) {
      if (guard.silentDrop) {
        setSubmitted(true);
        return;
      }
      setErrorMessage(guard.message || 'Please wait before submitting again.');
      return;
    }

    setSubmitting(true);
    try {
      let attachmentPath: string | undefined;
      let attachmentName: string | undefined;
      let attachmentSize: string | undefined;

      if (attachmentFile) {
        const uploaded = await uploadClientDrawingToSupabase(attachmentFile);
        attachmentPath = uploaded.path;
        attachmentName = uploaded.fileName;
        attachmentSize = uploaded.size;
      }

      const result = await addConsultationRequest({
        name: formData.name.trim(),
        firm: formData.firm.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim() || undefined,
        projectType: `Direct Consultation: ${formData.projectType}`,
        slabArea: formData.slabArea.trim() || undefined,
        targetDate: formData.targetDate.trim() || undefined,
        notes: formData.notes.trim() || undefined,
        status: 'new',
        attachmentPath,
        attachmentName,
        attachmentSize,
      });

      if (!result.ok) {
        setErrorMessage(
          result.error ||
            `Unable to submit your request right now. Please call ${contactPhone} or email ${contactEmail}.`
        );
        return;
      }

      recordFormSubmit('consultation_modal');
      setSubmitted(true);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : `Unable to submit your request right now. Please call ${contactPhone} or email ${contactEmail}.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-[#00356a]/50 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl bg-white rounded-3xl sm:rounded-[2rem] p-5 sm:p-7 md:p-8 shadow-bubble-lg border border-[#e5e9ee] max-h-[92vh] overflow-y-auto overscroll-contain"
      >
        {/* Close Button */}
        <button
          id="consultation-modal-close-btn"
          onClick={onClose}
          className="absolute top-4 right-4 sm:top-5 sm:right-5 w-10 h-10 flex items-center justify-center rounded-full bg-[#f4f6f8] text-[#00356a] hover:bg-[#e2e6eb] active:scale-95 transition-all cursor-pointer shadow-bubble-sm z-10"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {submitted ? (
          <div className="py-8 sm:py-12 text-center flex flex-col items-center">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#006e21]/10 text-[#006e21] flex items-center justify-center mb-4 shadow-bubble-sm">
              <CheckCircle2 className="w-8 h-8 sm:w-10 sm:h-10" />
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-[#00356a]">
              Consultation Request Received
            </h3>
            <p className="text-xs sm:text-sm text-[#00356a]/70 max-w-md mt-2 leading-relaxed">
              Thank you, <span className="font-semibold text-[#00356a]">{formData.name || 'Engineer'}</span>. Your inquiry has been received by the HOKI Engineering Desk. A specialist will respond to <span className="font-semibold text-[#00356a]">{formData.email}</span> shortly.
            </p>
            <div className="mt-4 p-4 rounded-2xl bg-[#f4f6f8] border border-[#e2e6eb] max-w-md w-full text-left text-xs text-[#00356a] space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-[#00356a]/60">Firm / Project:</span>
                <span className="font-semibold">{formData.firm || 'Independent'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#00356a]/60">Contact Email:</span>
                <span className="font-semibold">{formData.email}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#00356a]/60">Application:</span>
                <span className="font-bold text-[#006e21]">{formData.projectType}</span>
              </div>
              {attachmentFile && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#00356a]/60">Attachment:</span>
                  <span className="font-semibold truncate max-w-[220px]">{attachmentFile.name}</span>
                </div>
              )}
            </div>
            <div className="mt-6 sm:mt-8 flex flex-wrap items-center justify-center gap-3 w-full">
              <button
                onClick={resetForm}
                className="w-full sm:w-auto px-6 py-3 rounded-full bg-[#f4f6f8] hover:bg-[#e2e6eb] text-[#00356a] text-xs font-bold uppercase tracking-wider shadow-bubble-sm cursor-pointer transition-all min-h-[44px]"
              >
                Submit Another Inquiry
              </button>
              <button
                onClick={() => {
                  resetForm();
                  onClose();
                }}
                className="w-full sm:w-auto px-8 py-3 rounded-full bg-[#00356a] text-white text-xs font-bold uppercase tracking-wider shadow-bubble-sm hover:bg-[#002244] cursor-pointer transition-all min-h-[44px]"
              >
                Close Window
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2 mb-2 pr-10">
              <span className="text-[10.5px] font-bold tracking-widest text-[#006e21] uppercase bg-[#006e21]/10 px-3 py-1 rounded-full flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Technical Advisory Desk
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#00356a] pr-8">
              Talk to a HOKI Structural Engineer
            </h2>
            <p className="text-xs text-[#00356a]/70 mt-1 leading-relaxed">
              Connect with our structural laboratory team for custom TR34 dosage optimization, flexural toughness modeling, and full rebar mesh displacement calculations.
            </p>

            {errorMessage && (
              <div role="alert" className="mt-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <div>
                  <p className="font-semibold">{errorMessage}</p>
                  <p className="text-[11px] mt-1 text-rose-700/90">
                    Direct support: <span className="font-bold">{contactPhone}</span> · <span className="font-bold">{contactEmail}</span>
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 sm:mt-6 space-y-3.5 sm:space-y-4">
              {/* Honeypot field for bot filtering */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="consultation-website-field">Website</label>
                <input
                  id="consultation-website-field"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold text-[#00356a] uppercase tracking-wider mb-1">
                    Full Name *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Alex Morgan, PE"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-3 sm:py-2.5 rounded-2xl sm:rounded-full text-sm sm:text-xs text-[#00356a] bg-[#f4f6f8] border border-[#dce0e6] shadow-bubble-inset focus:outline-none focus:ring-2 focus:ring-[#00356a] min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold text-[#00356a] uppercase tracking-wider mb-1">
                    Engineering Firm / Contractor *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Vance Civil Engineering"
                    value={formData.firm}
                    onChange={(e) => setFormData({ ...formData, firm: e.target.value })}
                    className="w-full px-4 py-3 sm:py-2.5 rounded-2xl sm:rounded-full text-sm sm:text-xs text-[#00356a] bg-[#f4f6f8] border border-[#dce0e6] shadow-bubble-inset focus:outline-none focus:ring-2 focus:ring-[#00356a] min-h-[44px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold text-[#00356a] uppercase tracking-wider mb-1">
                    Corporate Email *
                  </label>
                  <input
                    required
                    type="email"
                    placeholder="name@company.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-4 py-3 sm:py-2.5 rounded-2xl sm:rounded-full text-sm sm:text-xs text-[#00356a] bg-[#f4f6f8] border border-[#dce0e6] shadow-bubble-inset focus:outline-none focus:ring-2 focus:ring-[#00356a] min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold text-[#00356a] uppercase tracking-wider mb-1">
                    Phone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    placeholder="+84 / +1 / +49..."
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-4 py-3 sm:py-2.5 rounded-2xl sm:rounded-full text-sm sm:text-xs text-[#00356a] bg-[#f4f6f8] border border-[#dce0e6] shadow-bubble-inset focus:outline-none focus:ring-2 focus:ring-[#00356a] min-h-[44px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold text-[#00356a] uppercase tracking-wider mb-1">
                    Project Sector
                  </label>
                  <select
                    value={formData.projectType}
                    onChange={(e) => setFormData({ ...formData, projectType: e.target.value })}
                    className="w-full px-4 py-3 sm:py-2.5 rounded-2xl sm:rounded-full text-sm sm:text-xs text-[#00356a] bg-[#f4f6f8] border border-[#dce0e6] shadow-bubble-inset focus:outline-none focus:ring-2 focus:ring-[#00356a] cursor-pointer min-h-[44px]"
                  >
                    <option value="Industrial Flooring">Industrial Flooring (Jointless)</option>
                    <option value="Tunneling & Mining">Tunneling & Mining Shotcrete</option>
                    <option value="Precast Elements">Precast Segments & Culverts</option>
                    <option value="Heavy Port Terminal">Port & Intermodal Terminal</option>
                    <option value="Commercial Slab">Commercial / Multi-Storey</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold text-[#00356a] uppercase tracking-wider mb-1">
                    Estimated Floor Area (m²)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 25,000 sqm"
                    value={formData.slabArea}
                    onChange={(e) => setFormData({ ...formData, slabArea: e.target.value })}
                    className="w-full px-4 py-3 sm:py-2.5 rounded-2xl sm:rounded-full text-sm sm:text-xs text-[#00356a] bg-[#f4f6f8] border border-[#dce0e6] shadow-bubble-inset focus:outline-none focus:ring-2 focus:ring-[#00356a] min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#00356a] uppercase tracking-wider mb-1">
                  Technical Requirements or Dynamic Loads
                </label>
                <textarea
                  rows={3}
                  placeholder="Specify wheel point loads, joint spacing target, concrete grade, or question about TR34 compliance..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-4 py-3 rounded-2xl text-sm sm:text-xs text-[#00356a] bg-[#f4f6f8] border border-[#dce0e6] shadow-bubble-inset focus:outline-none focus:ring-2 focus:ring-[#00356a]"
                />
              </div>

              {/* Real Drawing Upload Control */}
              <div className="p-3 bg-[#f4f6f8] rounded-2xl border border-dashed border-[#c2c8d2] hover:border-[#006e21] transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 relative">
                <label className="flex items-center gap-2 text-xs text-[#00356a]/80 cursor-pointer flex-1 min-w-0">
                  {attachmentFile ? (
                    <Paperclip className="w-4 h-4 text-[#006e21] shrink-0" />
                  ) : (
                    <Upload className="w-4 h-4 text-[#006e21] shrink-0" />
                  )}
                  <span className="truncate">
                    {attachmentFile
                      ? `${attachmentFile.name} (${(attachmentFile.size / 1024 / 1024).toFixed(2)} MB)`
                      : 'Attach Structural Drawings / CAD (.pdf, .dwg, .dxf, .rvt, .ifc, .jpg, .png — max 15 MB)'}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.dwg,.dxf,.rvt,.ifc,.png,.jpg,.jpeg"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      if (file && file.size > 15 * 1024 * 1024) {
                        setErrorMessage('Attachment exceeds the 15 MB limit.');
                        e.target.value = '';
                        setAttachmentFile(null);
                        return;
                      }
                      setErrorMessage(null);
                      setAttachmentFile(file);
                    }}
                    className="sr-only"
                  />
                </label>
                {attachmentFile ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-[10px] font-bold bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-full text-rose-700 border border-rose-200 cursor-pointer self-end sm:self-auto"
                  >
                    Remove
                  </button>
                ) : (
                  <span className="text-[10px] font-semibold bg-white px-2.5 py-1 rounded-full text-[#00356a] shadow-sm border border-[#e2e6eb] self-end sm:self-auto">
                    Optional
                  </span>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-full text-xs font-semibold text-[#00356a]/70 hover:text-[#00356a] cursor-pointer min-h-[44px] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-7 py-3 rounded-full text-xs font-bold uppercase tracking-wider bg-[#006e21] text-white shadow-bubble-sm hover:bg-[#005a1b] hover:shadow-bubble transition-all cursor-pointer min-h-[44px] disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Submitting…' : 'Submit Inquiry'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
