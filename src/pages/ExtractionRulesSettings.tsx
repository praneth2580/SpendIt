import { useState } from 'react';
import PageHeader from '../components/PageHeader';
import clsx from 'clsx';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { deleteExtractionRule, reorderExtractionRules } from '../store/appSlice';
import { describeRuleMatch } from '../lib/extractionRules';
import {
  EXTRACTION_RULE_TEMPLATES,
  templateToDraftRule,
} from '../lib/extractionRuleTemplates';
import type { ExtractionRuleTemplate } from '../lib/extractionRuleTemplates';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import BottomSheet from '../components/BottomSheet';
import ExtractionRuleForm from '../components/ExtractionRuleForm';
import type { ExtractionRule } from '../store/types';

function actionSummary(rule: ExtractionRule, categoryName?: string, accountName?: string) {
  const parts: string[] = [];
  if (categoryName) parts.push(categoryName);
  if (accountName) parts.push(accountName);
  if (rule.noteTemplate?.trim()) parts.push(`note: ${rule.noteTemplate.trim()}`);
  const prompts: string[] = [];
  if (rule.promptCategory) prompts.push('category');
  if (rule.promptAccount) prompts.push('account');
  if (rule.promptNote) prompts.push('note');
  if (prompts.length > 0) parts.push(`ask: ${prompts.join(', ')}`);
  return parts.length > 0 ? parts.join(', ') : 'ask for everything';
}

export default function ExtractionRulesSettings() {
  const dispatch = useAppDispatch();
  const { extractionRules, categories, accounts } = useAppSelector((state) => state.app);
  const [editingRule, setEditingRule] = useState<ExtractionRule | undefined>();
  const [draftFromTemplate, setDraftFromTemplate] = useState<
    ReturnType<typeof templateToDraftRule> | undefined
  >();
  const [showForm, setShowForm] = useState(false);

  const openCreate = () => {
    setEditingRule(undefined);
    setDraftFromTemplate(undefined);
    setShowForm(true);
  };

  const openFromTemplate = (template: ExtractionRuleTemplate) => {
    setEditingRule(undefined);
    setDraftFromTemplate(templateToDraftRule(template));
    setShowForm(true);
  };

  const openEdit = (rule: ExtractionRule) => {
    setEditingRule(rule);
    setDraftFromTemplate(undefined);
    setShowForm(true);
  };

  const moveRule = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= extractionRules.length) return;
    const ordered = [...extractionRules];
    const [item] = ordered.splice(index, 1);
    ordered.splice(nextIndex, 0, item);
    void dispatch(reorderExtractionRules(ordered.map((rule) => rule.id)));
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="SMS rules"
        back={{ to: '/settings/sms', label: 'Back to bank SMS' }}
        actions={
          <Button size="sm" onClick={openCreate}>
            Add rule
          </Button>
        }
      />

      <p className="text-muted text-[15px]">
        The first rule that matches a message sets its category and account.
      </p>

      {extractionRules.length === 0 ? (
        <Card>
          <p className="text-muted text-[14px]">No rules yet.</p>
          <Button className="mt-4" onClick={openCreate}>
            Create your first rule
          </Button>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {extractionRules.map((rule, index) => {
            const category = categories.find((item) => item.id === rule.categoryId);
            const account = accounts.find((item) => item.id === rule.accountId);

            return (
              <Card key={rule.id} padding="md">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-fg font-semibold">{rule.name}</h3>
                      <span
                        className={clsx(
                          'text-[13px] px-2 py-0.5 rounded-full border',
                          rule.enabled
                            ? 'border-success/30 text-success bg-success-muted'
                            : 'border-border text-muted bg-surface-2',
                        )}
                      >
                        {rule.enabled ? 'On' : 'Off'}
                      </span>
                    </div>
                    <p className="text-muted text-[13px] mt-2">
                      <span className="text-subtle">If </span>
                      {describeRuleMatch(rule)}
                    </p>
                    <p className="text-fg text-[14px] mt-2">
                      <span className="text-subtle">Then </span>
                      {actionSummary(rule, category?.name, account?.name)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveRule(index, -1)}
                      className="h-8 w-8 rounded-lg border border-border text-muted disabled:opacity-30"
                      aria-label="Move up"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">arrow_upward</span>
                    </button>
                    <button
                      type="button"
                      disabled={index === extractionRules.length - 1}
                      onClick={() => moveRule(index, 1)}
                      className="h-8 w-8 rounded-lg border border-border text-muted disabled:opacity-30"
                      aria-label="Move down"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">arrow_downward</span>
                    </button>
                  </div>
                </div>
                <div className="flex gap-2 mt-4">
                  <Button size="sm" variant="secondary" onClick={() => openEdit(rule)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void dispatch(deleteExtractionRule(rule.id))}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <section>
        <h2 className="text-h2 font-semibold text-fg px-1">Start from an example</h2>
        <p className="text-muted text-[15px] px-1 mb-2">Common Indian bank and UPI messages.</p>
        <Card padding="none" className="p-2">
          {EXTRACTION_RULE_TEMPLATES.map((template) => (
            <div key={template.id} className="flex items-center gap-3 px-2 py-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-fg text-[16px] font-medium">
                  {template.title.replace(' — ', ': ')}
                </h3>
                <p className="text-muted text-[14px]">{template.description.replace(' — ', ', ')}</p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Use ${template.title}`}
                onClick={() => openFromTemplate(template)}
              >
                Use
              </Button>
            </div>
          ))}
        </Card>
      </section>

      <BottomSheet
        open={showForm}
        title={editingRule ? 'Edit rule' : draftFromTemplate ? 'New rule from template' : 'New rule'}
        onClose={() => setShowForm(false)}
        maxWidthClassName="max-w-lg"
      >
        <ExtractionRuleForm
          rule={editingRule}
          draft={draftFromTemplate}
          onSaved={() => setShowForm(false)}
          onCancel={() => setShowForm(false)}
        />
      </BottomSheet>
    </div>
  );
}
