export interface ReceiptItem {
  name: string;
  quantity: number;
  measurement_unit: string;
  total_price_without_discount: number;
  unit_price: number;
  total_price_with_discount: number;
  discount: number;
  category: string;
  item_price_with_tax: boolean | 'True' | 'False';
}

export interface TaxItem {
  tax_name: string;
  percentage: number;
  tax_from_amount: number;
  tax: number;
  total: number;
  tax_included: boolean | 'True' | 'False';
}

export interface ReceiptData {
  store_name: string;
  country: string;
  receipt_type: string;
  address: string;
  datetime: string;
  currency: string;
  sub_total_amount: number | 'unknown';
  total_price: number;
  total_discount: number;
  all_items_price_with_tax: boolean | 'unknown';
  payment_method: 'card' | 'cash' | 'unknown';
  rounding: number;
  tax: number;
  taxes_not_included_sum: number;
  tips: number;
  items: ReceiptItem[];
  taxs_items: TaxItem[];
}

export interface VerifyRow {
  receiptNo: number;
  date: string;
  category: string;
  details: string;
  currency: string;
  amount: number;
  exchangeRate: number;
  baseAmount: number;
  originalIndex: number;
}
