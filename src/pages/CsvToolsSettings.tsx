import { useMemo, useState } from 'react';
import PageHeader from '../components/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  addAccount,
  addCategory,
  importTransactionsBulk,
  upsertPerson,
} from '../store/appSlice';
import { findPersonByName } from '../lib/people';
import { saveFile } from '../lib/saveFile';
import { store } from '../store';
import {
  buildPreviewFromNormalized,
  exportAccountsCsv,
  exportCategoriesCsv,
  exportTransactionsCsv,
} from '../lib/csv';
import {
  IMPORT_SOURCE_OPTIONS,
  getAdapter,
  parseImportCsv,
  readCsvFileAsText,
  type ImportSourceId,
} from '../lib/importers';

export default function CsvToolsSettings() {
  const dispatch = useAppDispatch();
  const { transactions, categories, accounts, people } = useAppSelector((s) => s.app);

  const [includeCatalog, setIncludeCatalog] = useState(true);
  const [source, setSource] = useState<ImportSourceId>('auto');
  const [file, setFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(() => {
    if (!csvText) return null;
    try {
      return parseImportCsv(csvText, source);
    } catch {
      return null;
    }
  }, [csvText, source]);

  const preview = useMemo(() => {
    if (!parsed) return null;
    try {
      return buildPreviewFromNormalized({
        rows: parsed.rows,
        existingTransactions: transactions,
        existingAccounts: accounts,
        existingCategories: categories,
        existingPeople: people,
        skippedInvalid: parsed.skippedInvalid,
      });
    } catch {
      return null;
    }
  }, [parsed, transactions, accounts, categories, people]);

  const sourceHint =
    source === 'auto'
      ? parsed
        ? `Detected: ${parsed.detected.label}${parsed.detected.confidence === 'low' ? ' (low confidence)' : ''}`
        : 'We’ll try Ivy Wallet, SpendIt, or Cashew from the CSV headers.'
      : getAdapter(source).hint;

  const exportNow = async () => {
    const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const files: Array<[string, string]> = [
      ['transactions', exportTransactionsCsv(transactions, categories, accounts, people)],
    ];
    if (includeCatalog) {
      files.push(['accounts', exportAccountsCsv(accounts)]);
      files.push(['categories', exportCategoriesCsv(categories)]);
    }
    setError(null);
    try {
      for (const [name, content] of files) {
        if (!(await saveFile(`spendit-${name}-${ts}.csv`, content, 'text/csv'))) return;
      }
    } catch {
      setError('Could not save the file. Try another folder.');
    }
  };

  const pickFile = async (f: File | null) => {
    setFile(f);
    setError(null);
    setCsvText('');
    if (!f) return;
    try {
      const text = await readCsvFileAsText(f);
      setCsvText(text);
    } catch {
      setError('Could not read file.');
    }
  };

  const runImport = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      for (const name of preview.missingAccounts) {
        await dispatch(
          addAccount({
            name,
            type: 'checking',
            icon: 'account_balance',
            color: 'primary',
            startingBalance: 0,
          }),
        ).unwrap();
      }

      for (const name of preview.missingCategories) {
        await dispatch(
          addCategory({
            name,
            icon: 'more_horiz',
            color: 'secondary',
            budget: 0,
            budgetEnabled: true,
            rolloverEnabled: false,
          }),
        ).unwrap();
      }

      for (const name of preview.missingPeople) {
        await dispatch(upsertPerson({ name })).unwrap();
      }

      const stateNow = store.getState().app;
      const accountByName = new Map(stateNow.accounts.map((a) => [a.name.trim().toLowerCase(), a.id]));
      const categoryByName = new Map(stateNow.categories.map((c) => [c.name.trim().toLowerCase(), c.id]));

      const personIdOf = (name?: string) =>
        name ? findPersonByName(stateNow.people, name)?.id : undefined;

      const transactionsToImport = preview.toCreate
        .map((t) => {
          const accountId =
            t.type === 'transfer'
              ? undefined
              : t.accountName
                ? accountByName.get(t.accountName.trim().toLowerCase())
                : undefined;
          const categoryId =
            t.type === 'expense' && t.categoryName
              ? categoryByName.get(t.categoryName.trim().toLowerCase())
              : undefined;
          const fromAccountId =
            t.type === 'transfer' && t.fromAccountName
              ? accountByName.get(t.fromAccountName.trim().toLowerCase())
              : undefined;
          const toAccountId =
            t.type === 'transfer' && t.toAccountName
              ? accountByName.get(t.toAccountName.trim().toLowerCase())
              : undefined;

          if (t.type === 'transfer') {
            if (fromAccountId && fromAccountId === toAccountId) return null;
          } else {
            const needsAccount = !t.paidByName && !t.offsetId;
            if ((needsAccount && !accountId) || (t.type === 'expense' && !categoryId)) return null;
          }

          return {
            id: t.id,
            createdAt: t.createdAt,
            type: t.type,
            amount: t.amount,
            merchant: t.merchant,
            icon: t.icon,
            iconColor: t.iconColor,
            categoryId,
            accountId,
            fromAccountId,
            toAccountId,
            recurringRuleId: t.recurringRuleId,
            personId: personIdOf(t.personName),
            paidById: personIdOf(t.paidByName),
            shares: t.shares?.flatMap(({ name, amount }) => {
              const personId = personIdOf(name);
              return personId ? [{ personId, amount }] : [];
            }),
            splits: t.splits?.flatMap(({ name, amount }) => {
              const splitId = categoryByName.get(name.trim().toLowerCase());
              return splitId ? [{ categoryId: splitId, amount }] : [];
            }),
            settlesDebt: t.settlesDebt,
            offsetId: t.offsetId,
            note: t.note,
            tags: t.tags,
            refundLinks: t.refundLinks,
            refundKind: t.refundKind,
            paymentMethod: t.paymentMethod,
          };
        })
        .filter((t): t is NonNullable<typeof t> => t != null);

      await dispatch(importTransactionsBulk(transactionsToImport)).unwrap();

      setShowConfirm(false);
      setFile(null);
      setCsvText('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Import and export" back={{ to: '/settings', label: 'Back to settings' }} />

      <Card>
        <h2 className="text-h2 font-semibold text-fg mb-1">Export</h2>
        <p className="text-muted text-[14px] mb-4">
          Saves your transactions as a spreadsheet file.
        </p>

        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span className="text-fg text-[14px]">Also export accounts &amp; categories</span>
          <input
            type="checkbox"
            className="h-5 w-5 accent-brand"
            checked={includeCatalog}
            onChange={(e) => setIncludeCatalog(e.target.checked)}
          />
        </label>

        <Button className="mt-4" fullWidth onClick={() => void exportNow()}>
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">download</span>
          Export CSV
        </Button>
      </Card>

      <Card>
        <h2 className="text-h2 font-semibold text-fg mb-1">Import</h2>
        <p className="text-muted text-[14px] mb-4">
          Choose the app the file came from (or auto-detect). We’ll preview changes and create missing
          accounts, categories and people by name.
        </p>

        <label className="block mb-3">
          <span className="text-fg text-[14px] font-medium">Source</span>
          <select
            className="mt-1.5 w-full rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-fg text-[14px]"
            value={source}
            onChange={(e) => setSource(e.target.value as ImportSourceId)}
          >
            {IMPORT_SOURCE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="block text-subtle text-[13px] mt-1.5">{sourceHint}</span>
        </label>

        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          onChange={(e) => void pickFile(e.target.files?.[0] ?? null)}
          className="block w-full text-[14px] text-muted file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border file:border-border file:bg-surface-2 file:text-fg file:font-medium hover:file:bg-elevated"
        />

        {file ? (
          <p className="text-subtle text-[13px] mt-2">
            Selected: <span className="text-fg">{file.name}</span>
          </p>
        ) : null}

        {error ? <p className="text-danger text-[13px] mt-2">{error}</p> : null}

        {parsed?.warnings.length ? (
          <ul className="mt-2 text-subtle text-[13px] list-disc pl-4 space-y-0.5">
            {parsed.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}

        {preview ? (
          <div className="mt-4 rounded-2xl border border-border bg-surface-2 p-4">
            <p className="text-fg font-semibold">Preview</p>
            {parsed ? (
              <p className="text-subtle text-[13px] mt-1">
                Format: {parsed.detected.label}
                {source === 'auto' ? `, ${parsed.detected.confidence} confidence` : null}
              </p>
            ) : null}
            <div className="text-muted text-[14px] mt-2 flex flex-col gap-1">
              <div>
                Will import <span className="text-fg font-semibold">{preview.toCreate.length}</span>{' '}
                transactions
              </div>
              <div>
                Will create <span className="text-fg font-semibold">{preview.missingAccounts.length}</span>{' '}
                accounts,{' '}
                <span className="text-fg font-semibold">{preview.missingCategories.length}</span>{' '}
                categories and{' '}
                <span className="text-fg font-semibold">{preview.missingPeople.length}</span> people
              </div>
              <div>
                Skipped <span className="text-fg font-semibold">{preview.skippedExisting}</span> duplicates
                and <span className="text-fg font-semibold">{preview.skippedInvalid}</span> invalid rows
              </div>
            </div>
            <Button
              className="mt-4"
              fullWidth
              disabled={busy || preview.toCreate.length === 0}
              onClick={() => setShowConfirm(true)}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">upload</span>
              Import
            </Button>
          </div>
        ) : null}
      </Card>

      <ConfirmDialog
        open={showConfirm}
        title="Import CSV?"
        description="We’ll add the new transactions to your database and create any missing accounts, categories and people by name. Duplicates will be skipped."
        confirmLabel="Import"
        cancelLabel="Cancel"
        loading={busy}
        onConfirm={() => void runImport()}
        onClose={() => {
          if (!busy) setShowConfirm(false);
        }}
      />
    </div>
  );
}
