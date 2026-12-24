import { useState } from 'react';
import { Button, Field, Note, Screen, T } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { inr } from '../lib/format';
import { C } from '../lib/theme';

export default function DeleteAccount() {
  const { sub, wallet, clear, notify } = useApp(); const [busy, run] = useAction(); const [text, setText] = useState(''); const bal = wallet?.balancePaise || 0;
  const block = sub ? 'You have a running plan. Cancel it first from Manage plan.' : bal ? `You have ${inr(bal)} in your wallet. Use it, or ask support to sort it out, before deleting.` : '';
  const del = () => run(async () => { await api('DELETE', '/me', { confirm: 'DELETE' }); await clear(); notify('Account deleted', 'Your profile and saved details are gone.'); }, 'Couldn\'t delete the account');
  return <Screen title="Delete account" foot={<Button kind="danger" title="Delete my account" onPress={del} busy={busy} disabled={!!block || text.trim().toUpperCase() !== 'DELETE'} />}>
    <T color={C.muted}>This removes your name, email, addresses and emergency contact. It can&apos;t be undone. Payment records are kept, as the law requires.</T>
    {block ? <Note bad icon="alert-circle-outline">{block}</Note> : <Field label="Type DELETE to confirm" value={text} onChangeText={setText} autoCapitalize="characters" autoCorrect={false} />}
  </Screen>;
}
