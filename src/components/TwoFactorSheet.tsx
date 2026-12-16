import { useState } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useAuth, type TotpEnrollment } from '../data/AuthProvider';
import { describeMfaError } from '../domain/auth';
import { isOnline } from '../lib/online';
import { colors, space } from '../theme';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { TextField } from './TextField';

interface Props {
  visible: boolean;
  /** id do autenticador ligado, ou null se a verificação está desligada. */
  factorId: string | null;
  onClose(changed: boolean): void;
}

/** use com key diferente a cada abertura, para começar sempre do zero. liga ou desliga a verificação em duas etapas com um app autenticador (google authenticator, authy, 1password...). */
export function TwoFactorSheet({ visible, factorId, onClose }: Props) {
  const auth = useAuth();
  const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setProblem(null);
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setProblem(describeMfaError(err, isOnline()));
    } finally {
      setLoading(false);
    }
  };

  const qrSvg = enrollment ? decodeURIComponent(enrollment.qrCode.slice(enrollment.qrCode.indexOf(',') + 1)) : null;
  const codeField = (
    <TextField
      label="código de 6 dígitos"
      value={code}
      onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
      keyboardType="number-pad"
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="000000"
    />
  );

  return (
    <Sheet visible={visible} onClose={() => !loading && onClose(false)} title="verificação em duas etapas">
      <View style={{ gap: space.lg }}>
        {factorId ? (
          <>
            <Text color={colors.textSoft}>
              está ligada: para entrar, além da senha, o teo pede o código do seu app autenticador. para desligar, digite o código de agora.
            </Text>
            {codeField}
            <Button
              label="desligar"
              variant="danger"
              loading={loading}
              disabled={code.length !== 6}
              onPress={() =>
                run(async () => {
                  // confirma que é a própria pessoa antes de tirar a proteção.
                  await auth.verifyMfa(code);
                  await auth.disableTotp(factorId);
                  onClose(true);
                })
              }
            />
          </>
        ) : enrollment ? (
          <>
            <Text color={colors.textSoft}>1. no app autenticador, adicione uma conta lendo este qr code.</Text>
            {qrSvg ? (
              <View style={{ alignSelf: 'center', backgroundColor: colors.white, padding: space.md }}>
                <SvgXml xml={qrSvg} width={180} height={180} />
              </View>
            ) : null}
            <Text variant="small" color={colors.textSoft} selectable>
              não dá para ler? digite esta chave no app: {enrollment.secret}
            </Text>
            <Text color={colors.textSoft}>2. digite o código que o app mostrar.</Text>
            {codeField}
            <Button
              label="ligar"
              loading={loading}
              disabled={code.length !== 6}
              onPress={() =>
                run(async () => {
                  await auth.confirmTotpEnrollment(enrollment.factorId, code);
                  onClose(true);
                })
              }
            />
          </>
        ) : (
          <>
            <Text color={colors.textSoft}>
              mesmo que alguém descubra sua senha, não consegue entrar sem o código que aparece no seu celular. você vai precisar de um
              app autenticador, como google authenticator, microsoft authenticator ou authy.
            </Text>
            <Button label="começar" loading={loading} onPress={() => run(async () => setEnrollment(await auth.startTotpEnrollment()))} />
          </>
        )}
        {problem ? (
          <Text variant="small" color={colors.danger} center>
            {problem}
          </Text>
        ) : null}
        <Button label="cancelar" variant="ghost" onPress={() => onClose(false)} disabled={loading} />
      </View>
    </Sheet>
  );
}
