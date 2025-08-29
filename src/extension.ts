import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

interface InvoiceLine {
    description: string;
    quantity: number;
    rate: number;
}

interface Invoice {
    id: string;
    number: number;
    issuedBy: string;
    billTo: string;
    date: string;
    dueDate: string;
    currency: string;
    items: InvoiceLine[];
}

const getStoragePath = (): string => {
    const storageDir = path.join(__dirname, '..', 'invoices');
    if (!fs.existsSync(storageDir)) fs.mkdirSync(storageDir);
    return path.join(storageDir, 'invoices.json');
};

const loadInvoices = (): Invoice[] => {
    const file = getStoragePath();
    if (!fs.existsSync(file)) return [];
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
};

const saveInvoices = (invoices: Invoice[]) => {
    fs.writeFileSync(getStoragePath(), JSON.stringify(invoices, null, 2));
};

export function activate(context: vscode.ExtensionContext) {
    // CREATE
    const newInvoice = vscode.commands.registerCommand('invoice.new', async () => {
        const issuedBy = await vscode.window.showInputBox({ prompt: 'Issued by (Your Company)' });
        const billTo = await vscode.window.showInputBox({ prompt: 'Bill To (Customer)' });
        const number = Date.now(); // simple incremental approach
        const date = new Date().toISOString().split('T')[0];
        const dueDate = await vscode.window.showInputBox({ prompt: 'Due Date (YYYY-MM-DD)' });
        const currency = await vscode.window.showInputBox({ prompt: 'Currency (e.g. USD, EUR, BRL)' });

        let items: InvoiceLine[] = [];
        let addMore = true;
        while (addMore) {
            const desc = await vscode.window.showInputBox({ prompt: 'Item description' });
            if (!desc) break;
            const qty = Number(await vscode.window.showInputBox({ prompt: 'Quantity' })) || 1;
            const rate = Number(await vscode.window.showInputBox({ prompt: 'Rate' })) || 0;
            items.push({ description: desc, quantity: qty, rate: rate });

            const more = await vscode.window.showQuickPick(['Yes', 'No'], { placeHolder: 'Add another item?' });
            addMore = more === 'Yes';
        }

        const invoice: Invoice = {
            id: uuidv4(),
            number,
            issuedBy: issuedBy || '',
            billTo: billTo || '',
            date,
            dueDate: dueDate || '',
            currency: currency || 'USD',
            items,
        };

        const invoices = loadInvoices();
        invoices.push(invoice);
        saveInvoices(invoices);

        // Generate markdown
        const md = generateMarkdown(invoice);
        const doc = await vscode.workspace.openTextDocument({ content: md, language: 'markdown' });
        vscode.window.showTextDocument(doc);
    });

    // LIST
    const listInvoices = vscode.commands.registerCommand('invoice.list', async () => {
        const invoices = loadInvoices();
        const pick = await vscode.window.showQuickPick(
            invoices.map((inv) => ({ label: `#${inv.number} - ${inv.billTo}`, description: inv.date, invoice: inv })),
            { placeHolder: 'Select an invoice' }
        );
        if (pick) {
            const md = generateMarkdown(pick.invoice);
            const doc = await vscode.workspace.openTextDocument({ content: md, language: 'markdown' });
            vscode.window.showTextDocument(doc);
        }
    });

    // DELETE
    const deleteInvoice = vscode.commands.registerCommand('invoice.delete', async () => {
        let invoices = loadInvoices();
        const pick = await vscode.window.showQuickPick(
            invoices.map((inv) => ({ label: `#${inv.number} - ${inv.billTo}`, invoice: inv }))
        );
        if (pick) {
            invoices = invoices.filter((i) => i.id !== pick.invoice.id);
            saveInvoices(invoices);
            vscode.window.showInformationMessage('Invoice deleted.');
        }
    });

    context.subscriptions.push(newInvoice, listInvoices, deleteInvoice);
}

const generateMarkdown = (invoice: Invoice): string => {
    const header = `# Invoice #${invoice.number}\n\n**Issued by:** ${invoice.issuedBy}\n\n**Bill To:** ${invoice.billTo}\n\n**Date:** ${invoice.date}\n**Due Date:** ${invoice.dueDate}\n\n`;
    const tableHeader = `| Item | Description | Quantity | Rate (${invoice.currency}) | Amount (${invoice.currency}) |\n|------|-------------|----------|-----------------|----------------|\n`;

    let total = 0;
    let rows = invoice.items
        .map((item, i) => {
            const amount = item.quantity * item.rate;
            total += amount;
            return `| ${i + 1} | ${item.description} | ${item.quantity} | ${item.rate.toFixed(2)} | ${amount.toFixed(2)} |`;
        })
        .join('\n');

    return `${header}${tableHeader}${rows}\n\n**Total: ${invoice.currency} ${total.toFixed(2)}**`;
};

export function deactivate() {}
