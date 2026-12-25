import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Wand2, X } from 'lucide-react';
import type { JavaParamSpec, JavaSignature, JavaTypeName } from '../../shared/types';
import {
  detectBooleanOutputFormat,
  JAVA_PARAM_TYPES,
  JAVA_RETURN_TYPES,
} from '../../shared/javaAdapter';
import {
  buildExecutableForLang,
  generateSolutionTemplateForLang,
} from '../../shared/solutionAdapter';

interface JavaSignatureModalProps {
  signature: JavaSignature;
  activeLang?: 'java' | 'cpp' | 'python';
  sampleOutputs?: string[];
  onSave: (nextSig: JavaSignature, regenerateTemplate: boolean) => void;
  onAutoDetect: () => JavaSignature;
  onClose: () => void;
}

const BOOL_PRESETS = [
  { id: 'true/false', label: 'true / false (Java default)', t: 'true', f: 'false' },
  { id: 'YES/NO', label: 'YES / NO', t: 'YES', f: 'NO' },
  { id: 'Yes/No', label: 'Yes / No', t: 'Yes', f: 'No' },
  { id: 'True/False', label: 'True / False', t: 'True', f: 'False' },
  { id: 'TRUE/FALSE', label: 'TRUE / FALSE', t: 'TRUE', f: 'FALSE' },
];

export const JavaSignatureModal: React.FC<JavaSignatureModalProps> = ({
  signature,
  activeLang = 'java',
  sampleOutputs = [],
  onSave,
  onAutoDetect,
  onClose,
}) => {
  const [draft, setDraft] = useState<JavaSignature>(() => ({
    ...signature,
    params: signature.params.map((p) => ({ ...p })),
  }));
  const [regenTemplate, setRegenTemplate] = useState(true);
  const langLabel =
    activeLang === 'cpp' ? 'C++' : activeLang === 'python' ? 'Python' : 'Java';
  const wrapperFile =
    activeLang === 'cpp' ? 'main.cpp' : activeLang === 'python' ? 'solution.py' : 'Main.java';

  const previewCode = useMemo(() => {
    const sol = generateSolutionTemplateForLang(draft, activeLang);
    return buildExecutableForLang(sol, draft, activeLang);
  }, [draft, activeLang]);

  const updateParam = (idx: number, patch: Partial<JavaParamSpec>) => {
    setDraft((prev) => ({
      ...prev,
      params: prev.params.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    }));
  };

  const addParam = () => {
    setDraft((prev) => ({
      ...prev,
      mode: 'method',
      params: [...prev.params, { name: `p${prev.params.length + 1}`, type: 'int', readMode: 'scalar' }],
    }));
  };

  const removeParam = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      params: prev.params.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="lf-modal-backdrop" onClick={onClose}>
      <div className="lf-modal" onClick={(e) => e.stopPropagation()}>
        <div className="lf-modal-header">
          <span>Customize Solution Signature ({langLabel})</span>
          <button type="button" className="lf-btn lf-btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="lf-modal-body">
          <div className="lf-setting-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {draft.inferredReason}
              </span>
              <button
                type="button"
                className="lf-btn lf-btn-sm"
                onClick={() => {
                  const detected = onAutoDetect();
                  setDraft(detected);
                }}
              >
                <Wand2 size={11} />
                <span>Re-detect</span>
              </button>
            </div>

            <div className="lf-form-grid">
              <div className="lf-field">
                <label>Wrapper Mode</label>
                <select
                  className="lf-select"
                  value={draft.mode}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, mode: e.target.value as 'method' | 'io' }))
                  }
                >
                  <option value="method">Method-based (LeetCode style)</option>
                  <option value="io">Generic FastScanner I/O</option>
                </select>
              </div>

              <div className="lf-field">
                <label>Method Name</label>
                <input
                  className="lf-input"
                  value={draft.methodName}
                  disabled={draft.mode === 'io'}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      methodName: e.target.value.replace(/[^A-Za-z0-9_]/g, '') || 'solve',
                    }))
                  }
                />
              </div>

              <div className="lf-field">
                <label>Return Type</label>
                <select
                  className="lf-select"
                  value={draft.returnType}
                  disabled={draft.mode === 'io'}
                  onChange={(e) => {
                    const nextType = e.target.value as JavaTypeName;
                    if (nextType === 'boolean') {
                      const lines = sampleOutputs.flatMap((o) => o.split(/\r?\n/));
                      const detected = detectBooleanOutputFormat(lines);
                      setDraft((prev) => ({
                        ...prev,
                        returnType: nextType,
                        booleanTrue: detected?.trueToken ?? 'true',
                        booleanFalse: detected?.falseToken ?? 'false',
                      }));
                    } else {
                      setDraft((prev) => ({ ...prev, returnType: nextType }));
                    }
                  }}
                >
                  {JAVA_RETURN_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {draft.mode === 'method' && (
              <>
                <div className="lf-toggle-row">
                  <label>Multiple test cases (reads integer <code>t</code> first)</label>
                  <input
                    type="checkbox"
                    checked={draft.hasTestCases}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, hasTestCases: e.target.checked }))
                    }
                  />
                </div>

                {draft.returnType === 'boolean' && (
                  <>
                    <div className="lf-field">
                      <label>Boolean Output Format</label>
                      <select
                        className="lf-select"
                        style={{ height: 32 }}
                        value={
                          BOOL_PRESETS.find(
                            (p) => p.t === draft.booleanTrue && p.f === draft.booleanFalse
                          )?.id ?? 'custom'
                        }
                        onChange={(e) => {
                          const found = BOOL_PRESETS.find((p) => p.id === e.target.value);
                          if (found) {
                            setDraft((prev) => ({
                              ...prev,
                              booleanTrue: found.t,
                              booleanFalse: found.f,
                            }));
                          }
                        }}
                      >
                        {BOOL_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                        <option value="custom">Custom tokens</option>
                      </select>
                    </div>
                    <div className="lf-form-grid">
                      <div className="lf-field">
                        <label>Output when true</label>
                        <input
                          className="lf-input"
                          value={draft.booleanTrue}
                          onChange={(e) => setDraft((prev) => ({ ...prev, booleanTrue: e.target.value }))}
                        />
                      </div>
                      <div className="lf-field">
                        <label>Output when false</label>
                        <input
                          className="lf-input"
                          value={draft.booleanFalse}
                          onChange={(e) => setDraft((prev) => ({ ...prev, booleanFalse: e.target.value }))}
                        />
                      </div>
                    </div>
                  </>
                )}

                {(draft.returnType.endsWith('[]') || draft.returnType.startsWith('List<')) &&
                  !draft.returnType.endsWith('[][]') && (
                    <div className="lf-form-grid">
                      <div className="lf-field">
                        <label>Array Separator</label>
                        <select
                          className="lf-select"
                          value={draft.arraySeparator}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              arraySeparator: e.target.value as ' ' | '\n',
                            }))
                          }
                        >
                          <option value=" ">Space separated</option>
                          <option value="\n">Newline separated</option>
                        </select>
                      </div>
                      <div className="lf-field" style={{ justifyContent: 'flex-end' }}>
                        <label className="lf-toggle-row" style={{ fontWeight: 500 }}>
                          <span>Print length line before array</span>
                          <input
                            type="checkbox"
                            checked={draft.printArrayLength}
                            onChange={(e) =>
                              setDraft((prev) => ({ ...prev, printArrayLength: e.target.checked }))
                            }
                          />
                        </label>
                      </div>
                    </div>
                  )}
              </>
            )}
          </div>

          {draft.mode === 'method' && (
            <div className="lf-setting-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4>Parameters (read from stdin in order)</h4>
                <button type="button" className="lf-btn lf-btn-sm" onClick={addParam}>
                  <Plus size={11} />
                  <span>Add Param</span>
                </button>
              </div>

              {draft.params.length === 0 && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  No parameters yet. Click "Add Param" to define input arguments.
                </div>
              )}

              {draft.params.map((p, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 140px 1fr auto',
                    gap: 8,
                    alignItems: 'center',
                  }}
                >
                  <input
                    className="lf-input"
                    value={p.name}
                    placeholder="paramName"
                    onChange={(e) =>
                      updateParam(idx, {
                        name: e.target.value.replace(/[^A-Za-z0-9_]/g, '') || `p${idx}`,
                      })
                    }
                  />
                  <select
                    className="lf-select"
                    style={{ height: 32 }}
                    value={p.type}
                    onChange={(e) =>
                      updateParam(idx, { type: e.target.value as Exclude<JavaTypeName, 'void'> })
                    }
                  >
                    {JAVA_PARAM_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    className="lf-input"
                    value={p.lenParam ?? ''}
                    placeholder="len param (e.g. n)"
                    title="For arrays/lists/matrices, optional previous param specifying length"
                    disabled={
                      !p.type.endsWith('[]') && !p.type.startsWith('List<')
                    }
                    onChange={(e) =>
                      updateParam(idx, {
                        lenParam: e.target.value.trim() || undefined,
                        readMode: e.target.value.trim() ? 'array-by-prev-param' : undefined,
                      })
                    }
                  />
                  <button
                    type="button"
                    className="lf-btn lf-btn-icon"
                    onClick={() => removeParam(idx)}
                    title="Remove parameter"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="lf-setting-card">
            <h4>Generated {wrapperFile} Wrapper Preview</h4>
            <pre className="lf-pre" style={{ maxHeight: 210, fontSize: 11.5 }}>
              {previewCode}
            </pre>
          </div>

          <label className="lf-toggle-row" style={{ fontSize: 12.5 }}>
            <span>Regenerate <code>class Solution</code> template with the new signature</span>
            <input
              type="checkbox"
              checked={regenTemplate}
              onChange={(e) => setRegenTemplate(e.target.checked)}
            />
          </label>
        </div>

        <div className="lf-modal-footer">
          <button type="button" className="lf-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="lf-btn lf-btn-primary"
            onClick={() => onSave({ ...draft, isCustom: true }, regenTemplate)}
          >
            Save Signature
          </button>
        </div>
      </div>
    </div>
  );
};
