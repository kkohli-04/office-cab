import { useLocalSearchParams } from 'expo-router';
import { Share } from 'react-native';
import { Button, Card, LoadError, Loading, Screen, T } from '../components/ui';
import { useLoad } from '../lib/useLoad';

export default function Receipt() {
  const { id } = useLocalSearchParams(); const { data, error, load } = useLoad(`/payments/${id}/receipt`);
  return <Screen title="Receipt" foot={data ? <Button title="Share receipt" onPress={() => Share.share({ message: data }).catch(() => {})} /> : null}>{error ? <LoadError error={error} retry={load} /> : !data ? <Loading /> : <Card><T selectable>{data}</T></Card>}</Screen>;
}
