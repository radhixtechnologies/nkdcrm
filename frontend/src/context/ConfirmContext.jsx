import React, { createContext, useContext, useState, useRef, useCallback } from 'react';
import { AlertTriangle, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { AnimatedModal } from '../components/ui/SaaSPrimitives';

const ConfirmContext = createContext(null);

const TONE_MAP = {
    danger: {
        icon: AlertTriangle,
        iconBg: 'bg-rose-50 text-rose-600 border-rose-200',
        btnCls: 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-500/25'
    },
    warning: {
        icon: ShieldAlert,
        iconBg: 'bg-amber-50 text-amber-600 border-amber-200',
        btnCls: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-500/25'
    },
    primary: {
        icon: CheckCircle2,
        iconBg: 'bg-primary-50 text-primary-600 border-primary-200',
        btnCls: 'btn-enterprise-primary btn-shimmer text-white'
    }
};

export const ConfirmProvider = ({ children }) => {
    const [dialogState, setDialogState] = useState(null);
    const resolverRef = useRef(null);

    const confirm = useCallback((optionsOrMessage) => {
        const opts = typeof optionsOrMessage === 'string'
            ? { message: optionsOrMessage }
            : (optionsOrMessage || {});

        return new Promise((resolve) => {
            if (resolverRef.current) {
                resolverRef.current(false);
            }
            resolverRef.current = resolve;
            setDialogState({
                title: opts.title || 'Please Confirm',
                message: opts.message || 'Are you sure you want to continue with this action?',
                details: opts.details || '',
                confirmText: opts.confirmText || 'Confirm',
                cancelText: opts.cancelText || 'Cancel',
                tone: opts.tone || 'danger'
            });
        });
    }, []);

    const closeWith = useCallback((result) => {
        const resolve = resolverRef.current;
        resolverRef.current = null;
        setDialogState(null);
        if (resolve) resolve(result);
    }, []);

    const tone = TONE_MAP[dialogState?.tone] || TONE_MAP.danger;
    const ToneIcon = tone.icon;

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            <AnimatedModal
                isOpen={Boolean(dialogState)}
                onClose={() => closeWith(false)}
                title={dialogState?.title || 'Please Confirm'}
                icon={ToneIcon}
                maxWidth="max-w-md"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => closeWith(false)}
                            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all active:scale-[0.98] cursor-pointer"
                        >
                            {dialogState?.cancelText || 'Cancel'}
                        </button>
                        <button
                            type="button"
                            autoFocus
                            onClick={() => closeWith(true)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition-all active:scale-[0.98] cursor-pointer ${tone.btnCls}`}
                        >
                            {dialogState?.confirmText || 'Confirm'}
                        </button>
                    </>
                }
            >
                <div className="flex items-start gap-3.5">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${tone.iconBg}`}>
                        <ToneIcon size={20} />
                    </div>
                    <div className="min-w-0 space-y-2">
                        <p className="text-sm font-medium text-slate-700 leading-relaxed">
                            {dialogState?.message}
                        </p>
                        {dialogState?.details && (
                            <p className="text-xs font-mono bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 text-slate-600 break-words">
                                {dialogState.details}
                            </p>
                        )}
                    </div>
                </div>
            </AnimatedModal>
        </ConfirmContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useConfirm = () => {
    const ctx = useContext(ConfirmContext);
    if (!ctx) {
        return async (opts) => window.confirm(typeof opts === 'string' ? opts : (opts?.message || 'Confirm?'));
    }
    return ctx;
};
