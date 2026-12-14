import React, { useMemo, useState } from 'react';
import {
  Client,
  InventoryCategory,
  InventoryItem,
  InventoryLog,
} from '../types/isp';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Package,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

interface InventoryManagerModalProps {
  items: InventoryItem[];
  logs: InventoryLog[];
  clients: Client[];
  onAddItem: (data: {
    name: string;
    category: InventoryCategory;
    unit: 'পিস' | 'মিটার' | 'রোল';
    totalQty: number;
    minStock?: number;
    unitPrice: number;
    serialOrBrand?: string;
    notes?: string;
  }) => void;
  onAdjustStock: (data: {
    itemId: string;
    action: 'stock_in' | 'issue_client' | 'return';
    qty: number;
    clientId?: string;
    clientName?: string;
    note?: string;
  }) => void;
  onUpdateMinStock?: (itemId: string, minStock: number) => void;
  onDeleteItem: (itemId: string) => void;
  onClose: () => void;
}

const CATEGORIES: InventoryCategory[] = [
  'ONU',
  'Router',
  'Fiber Cable',
  'Splitter / Box',
  'Set-Top Box',
  'Other',
];

export const InventoryManagerModal: React.FC<InventoryManagerModalProps> = ({
  items,
  logs,
  clients,
  onAddItem,
  onAdjustStock,
  onUpdateMinStock,
  onDeleteItem,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('ONU');
  const [unit, setUnit] = useState<'পিস' | 'মিটার' | 'রোল'>('পিস');
  const [totalQty, setTotalQty] = useState('');
  const [minStock, setMinStock] = useState('3');
  const [unitPrice, setUnitPrice] = useState('');
  const [serialOrBrand, setSerialOrBrand] = useState('');

  // Quick Issue / Restock panel state
  const [activeItem, setActiveItem] = useState<InventoryItem | null>(null);
  const [adjustAction, setAdjustAction] = useState<'stock_in' | 'issue_client' | 'return'>(
    'issue_client'
  );
  const [adjustQty, setAdjustQty] = useState('1');
  const [selectedClientId, setSelectedClientId] = useState<string>(clients[0]?.id || '');
  const [adjustNote, setAdjustNote] = useState('');

  const summary = useMemo(() => {
    let availableUnits = 0;
    let issuedUnits = 0;
    let stockValue = 0;
    const lowStockItems: InventoryItem[] = [];
    items.forEach((item) => {
      const avail = Math.max(0, item.totalQty - item.usedQty);
      const threshold = item.minStock !== undefined ? item.minStock : 3;
      availableUnits += avail;
      issuedUnits += item.usedQty;
      stockValue += avail * item.unitPrice;
      if (threshold > 0 && avail <= threshold) lowStockItems.push(item);
    });
    return {
      availableUnits,
      issuedUnits,
      stockValue,
      lowStockCount: lowStockItems.length,
      lowStockItems,
    };
  }, [items]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddItem({
      name: name.trim(),
      category,
      unit,
      totalQty: Math.max(0, Number(totalQty) || 0),
      minStock: Math.max(0, Number(minStock) || 0),
      unitPrice: Math.max(0, Number(unitPrice) || 0),
      serialOrBrand: serialOrBrand.trim() || undefined,
    });
    setName('');
    setTotalQty('');
    setMinStock('3');
    setUnitPrice('');
    setSerialOrBrand('');
  };

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    const qty = Math.max(1, Math.round(Number(adjustQty) || 0));
    const client =
      adjustAction === 'issue_client'
        ? clients.find((c) => c.id === selectedClientId)
        : undefined;
    onAdjustStock({
      itemId: activeItem.id,
      action: adjustAction,
      qty,
      clientId: client?.id,
      clientName: client?.clientName,
      note: adjustNote.trim() || undefined,
    });
    setActiveItem(null);
    setAdjustQty('1');
    setAdjustNote('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/75 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-5xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        <div className="px-5 py-4 bg-[#0f2347] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Package className="w-5 h-5 text-sky-300" />
            <div>
              <h2 className="text-sm sm:text-base font-bold">
                মালামাল ও ডিভাইস স্টক (ONU · Router · Cable · STB)
              </h2>
              <p className="text-xs text-slate-300">
                মজুদ স্টক, গ্রাহকের নিকট ইস্যু ও ব্যবহারের পূর্ণাঙ্গ হিসাব
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">মোট স্টক আইটেম</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">{items.length} টি</div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs text-emerald-800">হাতে মজুদ (Available)</div>
              <div className="text-lg font-bold text-emerald-700 mt-0.5">
                {summary.availableUnits} ইউনিট
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
              <div className="text-xs text-blue-800">গ্রাহককে দেওয়া (Issued)</div>
              <div className="text-lg font-bold text-blue-700 mt-0.5">
                {summary.issuedUnits} ইউনিট
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-xs text-amber-800">মজুদ মূল্য (Approx)</div>
              <div className="text-lg font-bold text-amber-800 mt-0.5">
                ৳{summary.stockValue.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          {summary.lowStockCount > 0 && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  লো-স্টক সতর্কতা ({summary.lowStockCount}টি পণ্য):{' '}
                  {summary.lowStockItems
                    .map((i) => `${i.name} (${Math.max(0, i.totalQty - i.usedQty)} ${i.unit})`)
                    .join(', ')}
                </span>
              </div>
              <span className="text-[11px] font-bold text-rose-700">দ্রুত নতুন স্টক যোগ করুন</span>
            </div>
          )}

          {/* Add New Inventory Item */}
          <form
            onSubmit={handleAddSubmit}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
          >
            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">পণ্যের নাম *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: V-SOL EPON ONU / Drop Cable"
                className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-3 text-slate-900"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">ক্যাটাগরি</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2 text-slate-900 font-semibold"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">পরিমাণ ও একক *</label>
              <div className="flex gap-1">
                <input
                  type="number"
                  value={totalQty}
                  onChange={(e) => setTotalQty(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2 font-bold tabular-nums"
                  required
                />
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as 'পিস' | 'মিটার' | 'রোল')}
                  className="min-h-[38px] bg-white border border-slate-300 rounded-lg px-1.5 text-slate-900"
                >
                  <option value="পিস">পিস</option>
                  <option value="মিটার">মিটার</option>
                  <option value="রোল">রোল</option>
                </select>
              </div>
            </div>
            <div className="sm:col-span-1">
              <label className="block font-semibold text-slate-700 mb-1">অ্যালার্ট সীমা</label>
              <input
                type="number"
                min={0}
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                placeholder="3"
                className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2 font-bold tabular-nums"
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block font-semibold text-slate-700 mb-1">মূল্য (৳)</label>
              <input
                type="number"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="৳0"
                className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2 font-bold tabular-nums"
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block font-semibold text-slate-700 mb-1">ব্র্যান্ড</label>
              <input
                type="text"
                value={serialOrBrand}
                onChange={(e) => setSerialOrBrand(e.target.value)}
                placeholder="TP-Link"
                className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2"
              />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#0f2347] hover:bg-slate-800 text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>স্টক যোগ</span>
              </button>
            </div>
          </form>

          {/* Inline Stock Issue / Restock Panel */}
          {activeItem && (
            <form
              onSubmit={handleAdjustSubmit}
              className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  স্টক আপডেট: {activeItem.name} (মজুদ: {Math.max(0, activeItem.totalQty - activeItem.usedQty)} {activeItem.unit})
                </span>
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  বাতিল
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">অ্যাকশন</label>
                  <select
                    value={adjustAction}
                    onChange={(e) =>
                      setAdjustAction(e.target.value as 'stock_in' | 'issue_client' | 'return')
                    }
                    className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2 font-semibold"
                  >
                    <option value="issue_client">গ্রাহকের কাছে ইস্যু</option>
                    <option value="stock_in">নতুন স্টক যোগ</option>
                    <option value="return">গ্রাহক থেকে ফেরত</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    পরিমাণ ({activeItem.unit})
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2.5 font-bold tabular-nums"
                    required
                  />
                </div>
                {adjustAction === 'issue_client' && (
                  <div className="sm:col-span-4">
                    <label className="block font-semibold text-slate-700 mb-1">গ্রাহক নির্বাচন</label>
                    <select
                      value={selectedClientId}
                      onChange={(e) => setSelectedClientId(e.target.value)}
                      className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.clientName} ({c.id})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className={adjustAction === 'issue_client' ? 'sm:col-span-3' : 'sm:col-span-7'}>
                  <label className="block font-semibold text-slate-700 mb-1">সিরিয়াল / নোট</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={adjustNote}
                      onChange={(e) => setAdjustNote(e.target.value)}
                      placeholder="SN / MAC / নোট"
                      className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2.5"
                    />
                    <button
                      type="submit"
                      className="min-h-[38px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer whitespace-nowrap"
                    >
                      সেভ
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* Inventory List */}
          {items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
              কোনো মালামাল যোগ করা হয়নি। উপরের ফর্ম থেকে ONU, রাউটার বা ফাইবার কেবল যোগ করুন।
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">পণ্য ও ক্যাটাগরি</th>
                    <th className="py-2.5 px-3 text-right">মোট</th>
                    <th className="py-2.5 px-3 text-right">ইস্যু</th>
                    <th className="py-2.5 px-3 text-right">মজুদ</th>
                    <th className="py-2.5 px-3 text-right">অ্যালার্ট সীমা</th>
                    <th className="py-2.5 px-3 text-right">মূল্য</th>
                    <th className="py-2.5 px-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const avail = Math.max(0, item.totalQty - item.usedQty);
                    const threshold = item.minStock !== undefined ? item.minStock : 3;
                    const isLow = threshold > 0 && avail <= threshold;
                    return (
                      <tr key={item.id} className={`hover:bg-slate-50 ${isLow ? 'bg-rose-50/40' : ''}`}>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{item.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {item.category}
                            {item.serialOrBrand ? ` · ${item.serialOrBrand}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">
                          {item.totalQty} {item.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right text-blue-700 font-semibold">
                          {item.usedQty} {item.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold">
                          <span className={isLow ? 'text-rose-600' : 'text-emerald-700'}>
                            {avail} {item.unit}
                          </span>
                          {isLow && (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-500 inline ml-1" />
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {onUpdateMinStock ? (
                            <input
                              type="number"
                              min={0}
                              value={threshold}
                              onChange={(e) =>
                                onUpdateMinStock(item.id, Math.max(0, Number(e.target.value) || 0))
                              }
                              className="w-14 text-right px-1.5 py-0.5 rounded border border-slate-200 bg-white font-bold text-slate-700"
                              title="সর্বনিম্ন স্টক অ্যালার্ট সীমা"
                            />
                          ) : (
                            <span className="text-slate-500">{threshold}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-700">
                          ৳{item.unitPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveItem(item);
                                setAdjustAction('issue_client');
                              }}
                              className="px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowUpRight className="w-3 h-3" /> ইস্যু
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveItem(item);
                                setAdjustAction('stock_in');
                              }}
                              className="px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowDownLeft className="w-3 h-3" /> +স্টক
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item.id)}
                              className="p-1 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Recent Movement Logs */}
          {logs.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-slate-700 mb-2">
                সাম্প্রতিক স্টক মুভমেন্ট লগ (সর্বশেষ ১০টি)
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                {logs.slice(0, 10).map((log) => (
                  <div key={log.id} className="px-3.5 py-2 flex items-center justify-between gap-2 bg-white">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900">{log.itemName}</span>{' '}
                      <span className="text-slate-500">
                        ·{' '}
                        {log.action === 'issue_client'
                          ? `ইস্যু -> ${log.clientName || 'গ্রাহক'}`
                          : log.action === 'stock_in'
                          ? 'স্টক যোগ'
                          : 'ফেরত'}
                        {log.note ? ` · ${log.note}` : ''}
                      </span>
                    </div>
                    <div className="shrink-0 text-slate-500 tabular-nums">
                      <span className="font-bold text-slate-800 mr-2">{log.qty}</span>
                      {new Date(log.date).toLocaleDateString('en-GB')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
