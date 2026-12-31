import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './src/lib/supabase';

type Role = 'customer' | 'rider' | 'admin';
type Tab = 'home' | 'deliveries' | 'profile' | 'book';
type Profile = { id: string; full_name: string; phone_e164: string; role: Role };
type CashCollectionSummary = { status: 'pending_handover' | 'reconciled'; collected_at: string; reconciled_at: string | null };
type Delivery = {
  id: string;
  public_reference: string;
  pickup_label: string;
  dropoff_label: string;
  quoted_fare_xof: number;
  payment_method: string;
  cash_collection?: CashCollectionSummary | null;
  status: string;
  created_at: string;
};
type RiderProfile = { is_approved: boolean; is_available: boolean; vehicle_type: string };
type DeliveryTracking = {
  delivery_id: string; reference: string; status: string;
  pickup_latitude: number | null; pickup_longitude: number | null;
  dropoff_latitude: number | null; dropoff_longitude: number | null;
  rider_latitude: number | null; rider_longitude: number | null;
  rider_location_updated_at: string | null;
};

const colors = {
  navy: '#075B35',
  teal: '#00853F',
  pale: '#F7FAF7',
  ink: '#183C2B',
  muted: '#71828A',
  line: '#DCE6E4',
  white: '#FFFFFF',
  amber: '#FFF8D8',
  red: '#CE1126',
  yellow: '#FCD116',
};

const money = (amount: number) => new Intl.NumberFormat('fr-FR').format(amount) + ' FCFA';
const statusLabel: Record<string, string> = {
  pending: 'Recherche d’un livreur',
  assigned: 'Livreur trouvé',
  accepted: 'Livraison acceptée',
  picked_up: 'Colis en route',
  delivered: 'Livraison terminée',
  cancelled: 'Annulée',
  failed: 'Échec de livraison',
};

function normalizeSenegalPhone(value: string) {
  const digits = value.replace(/\D/g, '');
  const full = digits.startsWith('221') ? digits : '221' + digits;
  return /^221[0-9]{9}$/.test(full) ? '+' + full : null;
}

function Button({ label, onPress, disabled = false, secondary = false }: {
  label: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
}) {
  return (
    <Pressable disabled={disabled} onPress={onPress}
      style={[styles.button, secondary && styles.buttonSecondary, disabled && styles.buttonDisabled]}>
      <Text style={[styles.buttonText, secondary && styles.buttonSecondaryText]}>{label}</Text>
    </Pressable>
  );
}

function Field({ label, value, onChangeText, placeholder, keyboardType = 'default', secureTextEntry = false }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder: string;
  keyboardType?: 'default' | 'phone-pad' | 'number-pad'; secureTextEntry?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder}
        placeholderTextColor="#98A7AD" keyboardType={keyboardType} secureTextEntry={secureTextEntry}
        autoCapitalize="none" style={styles.input} />
    </View>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [tab, setTab] = useState<Tab>('home');
  const [booting, setBooting] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [busy, setBusy] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [fullName, setFullName] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [vehicle, setVehicle] = useState('motorcycle');
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [customerPins, setCustomerPins] = useState<Record<string, { pin: string; smsSent: boolean }>>({});
  const [pickupLabel, setPickupLabel] = useState('');
  const [dropoffLabel, setDropoffLabel] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [parcelCategory, setParcelCategory] = useState('small_parcel');
  const [mapPoint, setMapPoint] = useState<'pickup' | 'dropoff'>('pickup');
  const [pickupPoint, setPickupPoint] = useState<{latitude:number;longitude:number}|null>(null);
  const [dropoffPoint, setDropoffPoint] = useState<{latitude:number;longitude:number}|null>(null);
  const [quote, setQuote] = useState<{quote_id:string;fare_xof:number;distance_meters:number;expires_at:string}|null>(null);
  const [trackingId, setTrackingId] = useState<string | null>(null);
  const [tracking, setTracking] = useState<DeliveryTracking | null>(null);
  const [error, setError] = useState('');
  // Ignore stale profile responses when auth changes or realtime refreshes overlap.
  const profileLoadSequence = useRef(0);
  const previousAppActive = useRef(appActive);

  useEffect(() => {
    if (!quote) return;
    const remainingMs = new Date(quote.expires_at).getTime() - Date.now();
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      setQuote(null);
      setError('Votre devis a expiré. Calculez un nouveau tarif avant de confirmer.');
      return;
    }
    const timeout = setTimeout(() => {
      setQuote(null);
      setError('Votre devis a expiré. Calculez un nouveau tarif avant de confirmer.');
    }, remainingMs);
    return () => clearTimeout(timeout);
  }, [quote]);

  const configured = Boolean(supabase);
  const userId = session?.user.id;
  const trackingEnabled = profile?.role === 'rider' && rider?.is_approved === true && (rider.is_available || deliveries.some(item => ['assigned', 'accepted', 'picked_up'].includes(item.status)));

  const loadProfile = useCallback(async (id: string) => {
    if (!supabase) return;
    const requestId = ++profileLoadSequence.current;
    try {
      const { data, error: profileError } = await supabase
        .from('profiles').select('id,full_name,phone_e164,role').eq('id', id).maybeSingle();
      if (requestId !== profileLoadSequence.current) return;
      if (profileError) {
        setError('Impossible de charger votre profil. Réessayez.');
        return;
      }
      let riderData: RiderProfile | null = null;
      if (data?.role === 'rider') {
        const riderResult = await supabase.from('rider_profiles')
          .select('is_approved,is_available,vehicle_type').eq('user_id', id).maybeSingle();
        if (requestId !== profileLoadSequence.current) return;
        if (riderResult.error) {
          setError('Impossible de charger votre statut de livreur. Réessayez.');
          return;
        }
        riderData = riderResult.data as RiderProfile | null;
      }

      let deliveryRows: Delivery[] = [];
      if (data) {
        const column = data.role === 'rider' ? 'rider_id' : 'customer_id';
        const deliveryResult = await supabase.from('deliveries')
          .select('id,public_reference,pickup_label,dropoff_label,quoted_fare_xof,payment_method,status,created_at')
          .eq(column, id).order('created_at', { ascending: false }).limit(20);
        if (requestId !== profileLoadSequence.current) return;
        if (deliveryResult.error) {
          setError('Impossible de charger vos livraisons. Réessayez.');
          return;
        }
        const rows = (deliveryResult.data ?? []) as Omit<Delivery, 'cash_collection'>[];
        if (rows.length) {
          const collectionsResult = await supabase.from('cash_collections')
            .select('delivery_id,status,collected_at,reconciled_at')
            .in('delivery_id', rows.map(row => row.id));
          if (requestId !== profileLoadSequence.current) return;
          if (collectionsResult.error) {
            setError('Impossible de charger le statut des encaissements. Réessayez.');
            return;
          }
          const collectionByDelivery = Object.fromEntries((collectionsResult.data ?? []).map(item => [item.delivery_id, {
            status: item.status, collected_at: item.collected_at, reconciled_at: item.reconciled_at,
          }]));
          deliveryRows = rows.map(row => ({ ...row, cash_collection: collectionByDelivery[row.id] ?? null }));
        } else {
          deliveryRows = [];
        }
      }

      if (requestId !== profileLoadSequence.current) return;
      setProfile(data as Profile | null);
      setRider(riderData);
      setDeliveries(deliveryRows);
    } catch (_error) {
      if (requestId === profileLoadSequence.current) {
        setError('Impossible de charger vos informations. Vérifiez votre connexion puis actualisez.');
      }
    }
  }, []);

  useEffect(() => {
    const wasActive = previousAppActive.current;
    previousAppActive.current = appActive;
    if (!wasActive && appActive && userId) void loadProfile(userId);
  }, [appActive, userId, loadProfile]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!supabase) {
      setBooting(false);
      return;
    }
    let active = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) {
        setError('Impossible de vérifier votre session. Vérifiez votre connexion puis réessayez.');
        setBooting(false);
        return;
      }
      setSession(data.session);
      if (data.session?.user) void loadProfile(data.session.user.id);
      setBooting(false);
    }).catch(() => {
      if (!active) return;
      setError('Impossible de vérifier votre session. Vérifiez votre connexion puis réessayez.');
      setBooting(false);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        setError('');
        void loadProfile(nextSession.user.id);
      } else {
        profileLoadSequence.current += 1;
        setProfile(null);
        setRider(null);
        setDeliveries([]);
        setTrackingId(null);
        setTracking(null);
      }
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  useEffect(() => {
    if (!supabase || !userId || !profile) return;
    const client = supabase;
    const channel = client.channel(`mobile-deliveries-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries' }, () => {
        void loadProfile(userId);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cash_collections' }, () => {
        void loadProfile(userId);
      })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [userId, profile?.role, loadProfile]);

  useEffect(() => {
    if (!supabase || !userId || !trackingEnabled || !appActive) return;
    const client = supabase;
    let active = true;
    let subscription: Location.LocationSubscription | null = null;
    let reportedError = false;

    const startTracking = async () => {
      const currentPermission = await Location.getForegroundPermissionsAsync();
      const permission = currentPermission.status === 'granted'
        ? currentPermission
        : await Location.requestForegroundPermissionsAsync();
      if (!active) return;
      if (permission.status !== 'granted') {
        setError('Autorisez la localisation pendant l’utilisation de YOBBUKO pour recevoir et effectuer des livraisons.');
        return;
      }

      const nextSubscription = await Location.watchPositionAsync({
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 30000,
        distanceInterval: 50,
      }, position => {
        if (!active) return;
        void client.rpc('update_rider_location', {
          p_lat: position.coords.latitude,
          p_lng: position.coords.longitude,
        }).then(({ error: locationError }) => {
          if (active && locationError && !reportedError) {
            reportedError = true;
            setError('La position du livreur n’a pas pu être actualisée. Vérifiez votre connexion.');
          }
        });
      });

      // The permission prompt or watcher setup may finish after this effect is cleaned up.
      if (!active) {
        nextSubscription.remove();
        return;
      }
      subscription = nextSubscription;
    };

    void startTracking().catch(() => {
      if (active && !reportedError) {
        reportedError = true;
        setError('Impossible de démarrer le partage de position. Vérifiez les autorisations de localisation.');
      }
    });

    return () => {
      active = false;
      subscription?.remove();
      subscription = null;
    };
  }, [userId, trackingEnabled, appActive]);

  useEffect(() => {
    if (!supabase || !trackingId || tab !== 'deliveries' || !appActive) {
      setTracking(null);
      return;
    }
    const client = supabase;
    let active = true;
    let requestInFlight = false;
    const loadTracking = async () => {
      // Avoid overlapping polling requests when the network or RPC is slow.
      if (!active || requestInFlight) return;
      requestInFlight = true;
      try {
        const { data, error: trackingError } = await client.rpc('get_delivery_tracking', {
          p_delivery_id: trackingId,
        });
        if (!active) return;
        if (trackingError || !data || typeof data !== 'object') {
          setError('Le suivi de cette livraison est momentanément indisponible.');
          return;
        }
        const result = data as DeliveryTracking;
        if (!result.delivery_id || !result.status) {
          setError('Les informations de suivi reçues sont incomplètes. Réessayez.');
          return;
        }
        setTracking(result);
        if (!['assigned', 'accepted', 'picked_up'].includes(result.status)) setTrackingId(null);
      } catch {
        if (active) setError('Connexion interrompue pendant le chargement du suivi. Réessayez.');
      } finally {
        requestInFlight = false;
      }
    };
    void loadTracking();
    const interval = setInterval(() => void loadTracking(), 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [trackingId, tab, appActive]);

  const sendOtp = async () => {
    if (!supabase) return;
    const phone = normalizeSenegalPhone(phoneInput);
    if (!phone) {
      setError('Entrez un numéro sénégalais valide de 9 chiffres, avec ou sans +221.');
      return;
    }
    if (fullName.trim().length < 2) {
      setError('Entrez votre nom complet.');
      return;
    }
    setBusy(true); setError('');
    try {
      const { error: authError } = await supabase.auth.signInWithOtp({
        phone,
        options: { shouldCreateUser: true, data: { full_name: fullName.trim() } },
      });
      if (authError) {
        const code = (authError as { code?: string }).code;
        const message = authError.message.toLowerCase();
        setError(code === 'otp_disabled' || message.includes('signups not allowed for otp')
          ? 'La création de nouveaux comptes par SMS est actuellement désactivée. L’équipe YOBBUKO doit activer les inscriptions pour accueillir de nouveaux clients.'
          : authError.message);
        return;
      }
      setPhoneInput(phone);
      setOtpSent(true);
    } catch (_error) {
      setError('Impossible d’envoyer le code SMS. Vérifiez votre connexion puis réessayez.');
    } finally { setBusy(false); }
  };

  const verifyOtp = async () => {
    if (!supabase) return;
    const phone = normalizeSenegalPhone(phoneInput);
    if (!phone || !/^\d{6}$/.test(otp.trim())) {
      setError('Saisissez le code SMS à 6 chiffres.');
      return;
    }
    setBusy(true); setError('');
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        phone, token: otp.trim(), type: 'sms',
      });
      if (verifyError) setError(verifyError.message);
    } catch (_error) {
      setError('Vérification impossible pour le moment. Vérifiez votre connexion et réessayez.');
    } finally { setBusy(false); }
  };

  const refresh = async () => {
    if (userId) await loadProfile(userId);
  };

  const cancelDelivery = async (deliveryId: string) => {
    if (!supabase || busy) return;
    setBusy(true); setError('');
    try {
      const { data, error: cancelError } = await supabase.rpc('cancel_own_pending_delivery', {
        p_delivery_id: deliveryId,
        p_reason: 'Cancelled by customer',
      });
      if (cancelError) { setError(cancelError.message); return; }
      if (data !== true) {
        setError('Cette livraison ne peut plus être annulée. Actualisez son statut.');
        await refresh();
        return;
      }
      await refresh();
      Alert.alert('Livraison annulée', 'Votre demande a bien été annulée.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’annuler la livraison. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const recordCashCollection = async (deliveryId: string) => {
    if (!supabase || busy) return;
    setBusy(true); setError('');
    try {
      const { data, error: collectionError } = await supabase.rpc('record_cash_collection', {
        p_delivery_id: deliveryId,
      });
      if (collectionError) { setError(collectionError.message); return; }
      if (data?.ok !== true) {
        setError('L’encaissement n’a pas été confirmé. Actualisez la livraison avant de réessayer.');
        return;
      }
      await refresh();
      Alert.alert('Encaissement enregistré', 'Le montant de ' + money(Number(data.amount_xof)) + ' est en attente de remise à l’administration.');
    } catch {
      setError('Impossible d’enregistrer l’encaissement. Vérifiez la livraison avant de réessayer.');
    } finally {
      setBusy(false);
    }
  };

  const issueCustomerDeliveryPin = async (deliveryId: string) => {
    if (!supabase || busy) return;
    setBusy(true); setError('');
    try {
      const { data, error: pinError } = await supabase.functions.invoke('issue-delivery-pin', {
        body: { delivery_id: deliveryId },
      });
      if (pinError) throw pinError;
      if (data?.ok !== true || typeof data.delivery_pin !== 'string' || !/^\d{6}$/.test(data.delivery_pin)) {
        throw new Error(data?.error ?? 'Le code de remise n’a pas pu être généré. Actualisez puis réessayez.');
      }
      setCustomerPins(current => ({
        ...current,
        [deliveryId]: { pin: data.delivery_pin, smsSent: data.sms_sent === true },
      }));
      Alert.alert(
        'Code de remise sécurisé',
        data.sms_sent === true
          ? 'Le code a été envoyé par SMS. Affichez-le uniquement au moment de remettre le colis au livreur.'
          : 'Le SMS n’est pas disponible pour le moment. Votre code est affiché dans votre livraison : communiquez-le au livreur uniquement lors de la remise du colis.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de générer le code de remise. Vérifiez votre connexion puis réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const applyAsRider = async () => {
    if (!supabase) return;
    setBusy(true); setError('');
    try {
      const { error: applyError } = await supabase.rpc('apply_as_rider', { p_vehicle_type: vehicle });
      if (applyError) { setError(applyError.message); return; }
      await refresh();
      Alert.alert('Candidature envoyée', 'Votre compte livreur attend la validation de YOBBUKO.');
    } catch (_error) {
      setError('Impossible de transmettre la candidature. Actualisez votre compte avant de réessayer.');
    } finally { setBusy(false); }
  };

  const toggleAvailability = async () => {
    if (!supabase || !rider || busy) return;
    setBusy(true); setError('');
    try {
      const goingOnline = !rider.is_available;
      if (goingOnline) {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') {
          setError('Autorisez la localisation pendant l’utilisation de YOBBUKO pour recevoir des courses à proximité.');
          return;
        }
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const { error: locationError } = await supabase.rpc('update_rider_location', {
          p_lat: position.coords.latitude,
          p_lng: position.coords.longitude,
        });
        if (locationError) { setError('Impossible de partager votre position. Réessayez avant de passer en ligne.'); return; }
      }
      const { error: availabilityError } = await supabase.rpc('set_rider_availability', {
        p_available: goingOnline,
      });
      if (availabilityError) { setError(availabilityError.message); return; }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de modifier votre disponibilité. Vérifiez la localisation et réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const requestQuote = async () => {
    if (!supabase || !pickupPoint || !dropoffPoint) {
      setError('Sélectionnez le point de retrait et la destination sur la carte.');
      return;
    }
    if (!pickupLabel.trim() || !dropoffLabel.trim()) {
      setError('Ajoutez un libellé pour le retrait et la destination.');
      return;
    }
    setBusy(true); setError(''); setQuote(null);
    try {
      const { data, error: quoteError } = await supabase.rpc('quote_delivery', {
        p_pickup_lat: pickupPoint.latitude,
        p_pickup_lng: pickupPoint.longitude,
        p_dropoff_lat: dropoffPoint.latitude,
        p_dropoff_lng: dropoffPoint.longitude,
      });
      if (quoteError) { setError(quoteError.message); return; }
      if (!data || typeof data.quote_id !== 'string' || !Number.isFinite(data.fare_xof) ||
          !Number.isFinite(data.distance_meters) || typeof data.expires_at !== 'string') {
        setError('Réponse tarifaire invalide. Vérifiez les points sélectionnés puis réessayez.');
        return;
      }
      setQuote(data as {quote_id:string;fare_xof:number;distance_meters:number;expires_at:string});
    } catch (_error) {
      setError('Impossible de calculer le tarif. Vérifiez votre connexion et réessayez.');
    } finally { setBusy(false); }
  };

  const placeDelivery = async () => {
    if (!supabase || !quote || busy) return;
    if (!Number.isFinite(new Date(quote.expires_at).getTime()) || new Date(quote.expires_at).getTime() <= Date.now()) {
      setQuote(null);
      setError('Votre devis a expiré. Calculez un nouveau tarif avant de confirmer.');
      return;
    }
    const phone = recipientPhone.trim() ? normalizeSenegalPhone(recipientPhone) : null;
    if (recipientPhone.trim() && !phone) {
      setError('Le numéro du destinataire doit être un numéro sénégalais valide.');
      return;
    }
    setBusy(true); setError('');
    try {
      const { data, error: createError } = await supabase.rpc('create_delivery_from_quote', {
        p_quote_id: quote.quote_id,
        p_pickup_label: pickupLabel.trim(),
        p_dropoff_label: dropoffLabel.trim(),
        p_parcel_category: parcelCategory,
        p_recipient_name: recipientName.trim() || null,
        p_recipient_phone: phone,
        p_customer_note: customerNote.trim() || null,
      });
      if (createError) throw createError;
      if (!data || typeof data !== 'object' ||
          typeof data.delivery_id !== 'string' || typeof data.reference !== 'string') {
        throw new Error('Réponse de création de livraison invalide. Actualisez vos livraisons avant de réessayer.');
      }

      const created = data as {delivery_id:string;reference:string;fare_xof:number};
      // The quote is consumed transactionally and reused by the backend on a retry,
      // so a lost response cannot create a second delivery for the same quote.
      let dispatchFailed = false;
      let dispatchData: any = null;
      try {
        const dispatchResult = await supabase.functions.invoke('dispatch-delivery', {
          body: { delivery_id: created.delivery_id },
        });
        dispatchData = dispatchResult.data;
        dispatchFailed = Boolean(dispatchResult.error);
      } catch (_dispatchError) {
        dispatchFailed = true;
      }

      setQuote(null);
      setPickupPoint(null); setDropoffPoint(null);
      setPickupLabel(''); setDropoffLabel(''); setRecipientName(''); setRecipientPhone(''); setCustomerNote('');
      setTab('deliveries');
      try {
        await refresh();
      } catch (_refreshError) {
        setError('Livraison enregistrée. Actualisez la liste pour voir son statut.');
      }

      if (dispatchFailed) {
        Alert.alert('Demande enregistrée', 'Votre livraison ' + created.reference + ' est enregistrée. La recherche du livreur sera relancée.');
      } else if (dispatchData?.assigned) {
        Alert.alert('Livraison enregistrée', 'Un livreur a été sollicité pour votre course ' + created.reference + '.');
      } else {
        Alert.alert('Livraison enregistrée', 'Votre course ' + created.reference + ' est en attente d’un livreur disponible.');
      }
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'Erreur réseau. Vérifiez vos livraisons avant de soumettre à nouveau.';
      setError(message);
      try { await refresh(); } catch (_refreshError) { /* Preserve the original booking error. */ }
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    setBusy(true);
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) setError(signOutError.message);
      else { setOtpSent(false); setOtp(''); setTab('home'); }
    } catch (_error) {
      setError('Déconnexion impossible pour le moment. Vérifiez votre connexion et réessayez.');
    } finally { setBusy(false); }
  };

  const riderDeliveryAction = async (deliveryId: string, action: 'accept' | 'reject' | 'pickup' | 'dropoff') => {
    if (!supabase || busy) return;
    setBusy(true); setError('');
    try {
      let result: any;
      if (action === 'accept') result = await supabase.rpc('accept_delivery', { p_delivery_id: deliveryId });
      if (action === 'reject') result = await supabase.rpc('reject_delivery_offer', { p_delivery_id: deliveryId });
      if (action === 'pickup') result = await supabase.rpc('confirm_delivery_pickup', { p_delivery_id: deliveryId });
      if (action === 'dropoff') result = await supabase.rpc('confirm_delivery_dropoff', {
        p_delivery_id: deliveryId, p_pin: pinInputs[deliveryId] ?? '',
      });
      if (result?.error) { setError(result.error.message); return; }
      if (action !== 'dropoff' && result?.data !== true) {
        setError(action === 'reject'
          ? 'Cette offre a expiré ou n’est plus disponible. La recherche d’un autre livreur a été relancée.'
          : 'Cette action n’a pas été confirmée. Actualisez vos livraisons.');
        await refresh();
        return;
      }
      if (action === 'dropoff' && result?.data?.ok !== true) {
        if (result?.data?.code === 'PIN_INCORRECT') {
          const remaining = result.data.attempts_remaining;
          setError(typeof remaining === 'number'
            ? 'Code incorrect. Il vous reste ' + remaining + ' tentative(s).'
            : 'Code incorrect. Vérifiez le code communiqué par le destinataire.');
        } else if (result?.data?.code === 'PIN_ATTEMPTS_EXCEEDED') {
          setError('Nombre maximal de tentatives atteint. Demandez une nouvelle vérification à l’assistance YOBBUKO.');
        } else {
          setError('La confirmation de livraison a échoué : ' + (result?.data?.code ?? 'erreur inconnue'));
        }
        return;
      }
      setPinInputs(current => ({ ...current, [deliveryId]: '' }));
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur réseau est survenue. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const title = useMemo(() => {
    if (tab === 'book') return 'Nouvelle livraison';
    if (tab === 'deliveries') return 'Mes livraisons';
    if (tab === 'profile') return 'Mon compte';
    return profile?.role === 'rider' ? 'Espace livreur' : 'Vos livraisons, simplement.';
  }, [profile?.role, tab]);

  if (booting) {
    return <SafeAreaView style={styles.center}><ActivityIndicator size="large" color={colors.teal} /><Text style={styles.muted}>Chargement de YOBBUKO…</Text></SafeAreaView>;
  }

  if (!configured) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.authCard}>
          <Brand />
          <Text style={styles.title}>Configuration requise</Text>
          <Text style={styles.body}>Ajoutez EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY dans le fichier .env de l’application mobile.</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar style="dark" />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
          <ScrollView contentContainerStyle={styles.authContainer} keyboardShouldPersistTaps="handled">
            <Brand />
            <View style={styles.authCard}>
              <Text style={styles.eyebrow}>BIENVENUE À DAKAR</Text>
              <Text style={styles.title}>{otpSent ? 'Vérifiez votre numéro' : 'Connectez-vous'}</Text>
              <Text style={styles.body}>{otpSent ? 'Un code de vérification a été demandé pour votre téléphone.' : 'Accédez à vos livraisons avec votre numéro de téléphone.'}</Text>
              {!otpSent ? <>
                <Field label="Nom complet" value={fullName} onChangeText={setFullName} placeholder="Votre nom" />
                <Field label="Téléphone" value={phoneInput} onChangeText={setPhoneInput} placeholder="77 123 45 67" keyboardType="phone-pad" />
                <Button label={busy ? 'Envoi en cours…' : 'Recevoir un code SMS'} onPress={sendOtp} disabled={busy} />
              </> : <>
                <Field label="Code à 6 chiffres" value={otp} onChangeText={setOtp} placeholder="123456" keyboardType="number-pad" />
                <Button label={busy ? 'Vérification…' : 'Vérifier et continuer'} onPress={verifyOtp} disabled={busy} />
                <Button label="Modifier le numéro" onPress={() => { setOtpSent(false); setOtp(''); setError(''); }} secondary />
              </>}
              {!!error && <Text style={styles.error}>{error}</Text>}
              <Text style={styles.small}>En continuant, vous acceptez les conditions d’utilisation et la politique de confidentialité de YOBBUKO.</Text>
            </View>
            <Text style={styles.footer}>La livraison, simplement.</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.authCard}>
          <Brand />
          <Text style={styles.title}>Préparation du compte</Text>
          <Text style={styles.body}>Votre session est active. Nous attendons la création de votre profil sécurisé.</Text>
          {!!error && <Text style={styles.error}>{error}</Text>}
          <Button label="Réessayer" onPress={refresh} />
          <Button label="Se déconnecter" onPress={signOut} secondary />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <Brand compact />
        <View style={styles.topRow}>
          <View><Text style={styles.eyebrow}>{profile.role === 'rider' ? 'ESPACE LIVREUR' : profile.role === 'admin' ? 'ADMINISTRATION' : 'ESPACE CLIENT'}</Text>
            <Text style={styles.pageTitle}>{title}</Text></View>
          <View style={styles.avatar}><Text style={styles.avatarText}>{profile.full_name.slice(0,1).toUpperCase()}</Text></View>
        </View>

        {tab === 'home' && profile.role === 'customer' && <>
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>Un colis à envoyer ?</Text>
            <Text style={styles.heroText}>Choisissez les adresses, obtenez votre tarif et suivez chaque étape depuis votre téléphone.</Text>
          </View>
          <Section title="Votre activité" />
          <View style={styles.statCard}><Text style={styles.statNumber}>{deliveries.length}</Text><Text style={styles.statLabel}>Livraison(s) enregistrée(s)</Text></View>
          <Button label="Commander une livraison" onPress={() => setTab('book')} />
          <Button label="Voir mes livraisons" onPress={() => setTab('deliveries')} secondary />
        </>}

        {tab === 'home' && profile.role === 'rider' && <>
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>Bonjour {profile.full_name.split(' ')[0]} !</Text>
            <Text style={styles.heroText}>{rider?.is_approved ? 'Votre compte livreur est validé.' : 'Votre candidature est enregistrée et attend la validation de l’équipe.'}</Text>
          </View>
          {!rider?.is_approved ? <View style={styles.notice}><Text style={styles.noticeTitle}>Validation en attente</Text><Text style={styles.body}>Vous ne recevrez aucune course avant l’approbation de votre compte.</Text></View> :
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Disponibilité</Text>
              <Text style={styles.body}>{rider.is_available ? 'Vous êtes en ligne et pouvez recevoir des offres.' : 'Vous êtes hors ligne.'}</Text>
              <Text style={styles.muted}>Votre position est partagée uniquement pendant que vous êtes en ligne ou sur une livraison active, et seulement lorsque l’application est ouverte.</Text>
              <Button label={busy ? 'Mise à jour…' : rider.is_available ? 'Passer hors ligne' : 'Passer en ligne'} onPress={toggleAvailability} disabled={busy} />
            </View>}
          <Section title="Offres de livraison" />
          {deliveries.filter(item => item.status === 'assigned').length === 0
            ? <View style={styles.empty}><Text style={styles.emptyTitle}>Aucune offre en attente</Text><Text style={styles.body}>Les nouvelles courses apparaîtront ici dès qu’elles vous seront attribuées.</Text></View>
            : deliveries.filter(item => item.status === 'assigned').map(item => <View key={item.id} style={styles.deliveryCard}>
                <View style={styles.deliveryTop}><Text style={styles.reference}>{item.public_reference}</Text><Text style={styles.fare}>{money(item.quoted_fare_xof)}</Text></View>
                <Text style={styles.route}>{item.pickup_label}</Text><Text style={styles.routeMuted}>↓ {item.dropoff_label}</Text>
                <View style={styles.actionRow}>
                  <View style={styles.actionFlex}><Button label="Accepter" onPress={() => riderDeliveryAction(item.id, 'accept')} disabled={busy} /></View>
                  <View style={styles.actionFlex}><Button label="Refuser" onPress={() => riderDeliveryAction(item.id, 'reject')} disabled={busy} secondary /></View>
                </View>
              </View>)}
          <Button label="Voir toutes mes courses" onPress={() => setTab('deliveries')} secondary />
          <Button label="Actualiser" onPress={refresh} secondary />
        </>}

        {tab === 'home' && profile.role === 'admin' && <View style={styles.notice}><Text style={styles.noticeTitle}>Compte administrateur</Text><Text style={styles.body}>Utilisez la console d’opérations sécurisée pour gérer les zones, les livreurs et les courses.</Text></View>}

        {tab === 'book' && profile.role === 'customer' && <>
          <Text style={styles.body}>Choisissez le retrait et la destination en touchant la carte. Le tarif est calculé par le serveur selon la zone et la distance.</Text>
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>1. Choisir les emplacements</Text>
            <View style={styles.vehicleRow}>
              <View style={styles.actionFlex}><Button label={mapPoint === 'pickup' ? 'Choisir le retrait ✓' : 'Point de retrait'} onPress={() => setMapPoint('pickup')} secondary={mapPoint !== 'pickup'} /></View>
              <View style={styles.actionFlex}><Button label={mapPoint === 'dropoff' ? 'Choisir la destination ✓' : 'Destination'} onPress={() => setMapPoint('dropoff')} secondary={mapPoint !== 'dropoff'} /></View>
            </View>
            <MapView style={styles.map} initialRegion={{latitude:14.7167,longitude:-17.4677,latitudeDelta:0.12,longitudeDelta:0.12}}
              onPress={event => {
                const point = event.nativeEvent.coordinate;
                if (mapPoint === 'pickup') { setPickupPoint(point); setQuote(null); }
                else { setDropoffPoint(point); setQuote(null); }
              }}>
              {pickupPoint && <Marker coordinate={pickupPoint} title="Retrait" pinColor="#12A89D" />}
              {dropoffPoint && <Marker coordinate={dropoffPoint} title="Destination" pinColor="#E28B35" />}
            </MapView>
            <Text style={styles.small}>Touchez la carte pour placer le point actuellement sélectionné. La zone de service doit être configurée pour que le devis soit accepté.</Text>
            <Field label="Adresse ou repère de retrait" value={pickupLabel} onChangeText={value => {setPickupLabel(value);setQuote(null);}} placeholder="Ex. Plateau, Avenue Pompidou" />
            <Field label="Adresse ou repère de destination" value={dropoffLabel} onChangeText={value => {setDropoffLabel(value);setQuote(null);}} placeholder="Ex. Almadies, près du rond-point" />
          </View>
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>2. Détails du colis</Text>
            <Text style={styles.fieldLabel}>Type de colis</Text>
            <View style={styles.vehicleRow}>
              {['small_parcel','document','medium_parcel'].map(value => <View key={value} style={styles.actionFlex}><Button label={value === 'small_parcel' ? 'Petit' : value === 'document' ? 'Document' : 'Moyen'} onPress={() => {setParcelCategory(value);setQuote(null);}} secondary={parcelCategory !== value} /></View>)}
            </View>
            <Field label="Nom du destinataire (facultatif)" value={recipientName} onChangeText={setRecipientName} placeholder="Nom du destinataire" />
            <Field label="Téléphone du destinataire (facultatif)" value={recipientPhone} onChangeText={setRecipientPhone} placeholder="77 123 45 67" keyboardType="phone-pad" />
            <Field label="Instructions (facultatif)" value={customerNote} onChangeText={setCustomerNote} placeholder="Précisions pour le livreur" />
          </View>
          {!quote ? <Button label={busy ? 'Calcul du tarif…' : 'Calculer le tarif'} onPress={requestQuote} disabled={busy || !pickupPoint || !dropoffPoint} /> :
            <View style={styles.quoteCard}>
              <Text style={styles.eyebrow}>DEVIS FOURNI PAR YOBBUKO</Text>
              <Text style={styles.quoteAmount}>{money(quote.fare_xof)}</Text>
              <Text style={styles.body}>Distance estimée : {(quote.distance_meters / 1000).toFixed(1)} km • Devis valable jusqu’à expiration</Text>
              <Text style={styles.body}>Paiement en espèces auprès du livreur, après confirmation du code de réception.</Text>
              <Button label={busy ? 'Enregistrement…' : 'Confirmer la demande'} onPress={placeDelivery} disabled={busy} />
              <Button label="Recalculer le tarif" onPress={requestQuote} disabled={busy} secondary />
            </View>}
        </>}
        {tab === 'deliveries' && <>
          <Text style={styles.body}>Historique synchronisé avec votre compte YOBBUKO.</Text>
          {deliveries.length === 0 ? <View style={styles.empty}><Text style={styles.emptyTitle}>Aucune livraison pour le moment</Text><Text style={styles.body}>Vos courses apparaîtront ici.</Text></View> :
            deliveries.map(item => <View key={item.id} style={styles.deliveryCard}>
              <View style={styles.deliveryTop}><Text style={styles.reference}>{item.public_reference}</Text><Text style={styles.fare}>{money(item.quoted_fare_xof)}</Text></View>
              <Text style={styles.route}>{item.pickup_label}</Text><Text style={styles.routeMuted}>↓ {item.dropoff_label}</Text>
              <Text style={styles.status}>{statusLabel[item.status] ?? item.status}</Text>
              {profile.role === 'customer' && item.payment_method === 'cash' && <Text style={styles.muted}>Paiement en espèces au livreur après confirmation de réception.</Text>}
              {profile.role === 'customer' && ['assigned','accepted','picked_up'].includes(item.status) && <>
                {customerPins[item.id] ? <View style={styles.notice}>
                  <Text style={styles.noticeTitle}>Votre code de remise : {customerPins[item.id].pin}</Text>
                  <Text style={styles.body}>{customerPins[item.id].smsSent ? 'Code envoyé par SMS. ' : 'SMS non envoyé — utilisez ce code. '}Ne communiquez ce code au livreur qu’au moment où vous lui remettez le colis.</Text>
                  <Button label={busy ? 'Actualisation…' : 'Actualiser mon code'} onPress={() => issueCustomerDeliveryPin(item.id)} disabled={busy} secondary />
                </View> : <Button label={busy ? 'Génération…' : 'Afficher mon code de remise'} onPress={() => issueCustomerDeliveryPin(item.id)} disabled={busy} />}
              </>}

              {profile.role === 'rider' && item.status === 'delivered' && item.payment_method === 'cash' && !item.cash_collection && <Button label={busy ? 'Enregistrement…' : 'Enregistrer l’encaissement espèces'} onPress={() => recordCashCollection(item.id)} disabled={busy} />}
              {profile.role === 'rider' && item.cash_collection?.status === 'pending_handover' && <Text style={styles.muted}>Espèces encaissées — remise à l’administration en attente.</Text>}
              {profile.role === 'rider' && item.cash_collection?.status === 'reconciled' && <Text style={styles.muted}>Remise d’espèces confirmée par l’administration.</Text>}
              {profile.role === 'customer' && item.status === 'pending' && <Button label={busy ? 'Annulation…' : 'Annuler la livraison'} onPress={() => Alert.alert('Annuler cette livraison ?', 'Cette action est possible uniquement avant l’attribution à un livreur.', [{ text: 'Garder', style: 'cancel' }, { text: 'Annuler', style: 'destructive', onPress: () => { void cancelDelivery(item.id); } }])} disabled={busy} secondary />}
              {profile.role === 'customer' && ['assigned','accepted','picked_up'].includes(item.status) && <Button
                label={trackingId === item.id ? 'Masquer le suivi' : 'Suivre le livreur'}
                onPress={() => setTrackingId(current => current === item.id ? null : item.id)}
                secondary
              />}
              {profile.role === 'customer' && trackingId === item.id && !tracking && <Text style={styles.muted}>Chargement du suivi de votre livraison…</Text>}
          {profile.role === 'customer' && trackingId === item.id && tracking?.delivery_id === item.id && <View style={styles.panel}>
            <Text style={styles.panelTitle}>Suivi de la livraison {tracking.reference}</Text>
            {tracking.pickup_latitude !== null && tracking.pickup_longitude !== null &&
             tracking.dropoff_latitude !== null && tracking.dropoff_longitude !== null ? <MapView
              style={{ height: 230, width: '100%', borderRadius: 14, marginTop: 12 }}
              initialRegion={{
                latitude: tracking.pickup_latitude,
                longitude: tracking.pickup_longitude,
                latitudeDelta: 0.045,
                longitudeDelta: 0.045,
              }}
              scrollEnabled zoomEnabled>
              <Marker coordinate={{ latitude: tracking.pickup_latitude, longitude: tracking.pickup_longitude }} title="Retrait" pinColor="#12A89D"/>
              <Marker coordinate={{ latitude: tracking.dropoff_latitude, longitude: tracking.dropoff_longitude }} title="Destination" pinColor="#142B3B"/>
              {tracking.rider_latitude !== null && tracking.rider_longitude !== null && <Marker
                coordinate={{ latitude: tracking.rider_latitude, longitude: tracking.rider_longitude }}
                title="Position du livreur" description="Dernière position reçue" pinColor="#E09A32"/>}
            </MapView> : <Text style={styles.body}>Les coordonnées de cette livraison ne sont pas disponibles.</Text>}
            <Text style={styles.body}>{tracking.rider_location_updated_at
              ? 'Dernière position reçue : ' + new Date(tracking.rider_location_updated_at).toLocaleTimeString('fr-FR',{timeZone:'Africa/Dakar'})
              : 'La position du livreur sera affichée dès qu’elle sera disponible.'}</Text>
            <Text style={styles.muted}>Le suivi s’actualise automatiquement toutes les 15 secondes pendant que cet écran est ouvert.</Text>
          </View>}
              {profile.role === 'rider' && item.status === 'assigned' && <View style={styles.actionRow}>
                <View style={styles.actionFlex}><Button label="Accepter" onPress={() => riderDeliveryAction(item.id, 'accept')} disabled={busy} /></View>
                <View style={styles.actionFlex}><Button label="Refuser" onPress={() => riderDeliveryAction(item.id, 'reject')} disabled={busy} secondary /></View>
              </View>}
              {profile.role === 'rider' && item.status === 'accepted' && <Button label="Confirmer la collecte" onPress={() => riderDeliveryAction(item.id, 'pickup')} disabled={busy} />}
              {profile.role === 'rider' && item.status === 'picked_up' && <>
                <Field label="Code de réception du destinataire" value={pinInputs[item.id] ?? ''} onChangeText={value => setPinInputs(current => ({ ...current, [item.id]: value.replace(/\D/g, '').slice(0,6) }))} placeholder="Code à 6 chiffres" keyboardType="number-pad" />
                <Button label="Confirmer la livraison" onPress={() => riderDeliveryAction(item.id, 'dropoff')} disabled={busy || (pinInputs[item.id] ?? '').length !== 6} />
              </>}
            </View>)}
          <Button label="Actualiser" onPress={refresh} secondary />
        </>}

        {tab === 'profile' && <>
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>{profile.full_name}</Text>
            <Text style={styles.body}>{profile.phone_e164}</Text>
            <Text style={styles.rolePill}>{profile.role === 'rider' ? 'LIVREUR' : profile.role === 'admin' ? 'ADMINISTRATEUR' : 'CLIENT'}</Text>
          </View>
          {profile.role === 'customer' && <>
            <Section title="Devenir livreur" />
            <Text style={styles.body}>Vous souhaitez rejoindre le réseau YOBBUKO ? Soumettez votre candidature.</Text>
            <Text style={styles.fieldLabel}>Votre véhicule</Text>
            <View style={styles.vehicleRow}>
              {['motorcycle','scooter','bicycle'].map(value => <Pressable key={value} onPress={() => setVehicle(value)} style={[styles.vehicleOption, vehicle === value && styles.vehicleSelected]}><Text style={[styles.vehicleText, vehicle === value && styles.vehicleTextSelected]}>{value === 'motorcycle' ? 'Moto' : value === 'scooter' ? 'Scooter' : 'Vélo'}</Text></Pressable>)}
            </View>
            <Button label={busy ? 'Envoi…' : 'Déposer ma candidature'} onPress={applyAsRider} disabled={busy} />
          </>}
          <Button label={busy ? 'Veuillez patienter…' : 'Se déconnecter'} onPress={signOut} disabled={busy} secondary />
        </>}

        {!!error && <Text style={styles.error}>{error}</Text>}
        <View style={styles.bottomNav}>
          {(['home','deliveries','profile'] as Tab[]).map(item => <Pressable key={item} onPress={() => { setTab(item); if (item !== 'deliveries') setTrackingId(null); setError(''); }} style={styles.navItem}><Text style={[styles.navText, tab === item && styles.navActive]}>{item === 'home' ? 'Accueil' : item === 'deliveries' ? 'Livraisons' : 'Profil'}</Text></Pressable>)}
        </View>
        <Text style={styles.footer}>YOBBUKO • La livraison, simplement.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return <View style={[styles.brand, compact && styles.brandCompact]}>
    <View style={styles.brandLine}><View style={styles.brandMark}><Text style={styles.brandStar}>★</Text></View><Text style={styles.logo}>yobbuko</Text></View>
    <View style={styles.brandStripe}><View style={styles.stripeGreen}/><View style={styles.stripeYellow}/><View style={styles.stripeRed}/></View>
    <Text style={styles.caption}>LIVRAISON RAPIDE AU SÉNÉGAL</Text>
  </View>;
}
function Section({ title }: { title: string }) { return <Text style={styles.sectionTitle}>{title}</Text>; }

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: colors.pale },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.pale, gap: 12 },
  container: { padding: 22, paddingBottom: 38 },
  authContainer: { flexGrow: 1, justifyContent: 'center', padding: 22 },
  brand: { marginTop: 18, marginBottom: 28, alignSelf: 'flex-start' },
  brandCompact: { marginTop: 8, marginBottom: 24 },
  brandLine: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.yellow },
  brandStar: { color: colors.yellow, fontSize: 17, fontWeight: '900' },
  logo: { color: colors.navy, fontSize: 29, fontWeight: '900', letterSpacing: -1.2 },
  brandStripe: { flexDirection: 'row', height: 4, marginTop: 5, borderRadius: 4, overflow: 'hidden' },
  stripeGreen: { flex: 1, backgroundColor: colors.teal },
  stripeYellow: { flex: 1, backgroundColor: colors.yellow },
  stripeRed: { flex: 1, backgroundColor: colors.red },
  caption: { color: colors.muted, fontSize: 9, letterSpacing: 1.4, marginTop: 6, fontWeight: '800' },
  authCard: { backgroundColor: colors.white, borderRadius: 22, padding: 22, marginTop: 12, shadowColor: '#142B3B', shadowOpacity: 0.06, shadowRadius: 16, elevation: 2 },
  eyebrow: { color: colors.teal, fontSize: 10, letterSpacing: 1.5, fontWeight: '900' },
  title: { color: colors.navy, fontSize: 28, lineHeight: 34, fontWeight: '900', marginTop: 10 },
  pageTitle: { color: colors.navy, fontSize: 25, fontWeight: '900', marginTop: 5 },
  body: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 8 },
  fieldWrap: { marginTop: 18 },
  fieldLabel: { color: colors.ink, fontSize: 12, fontWeight: '800', marginBottom: 7 },
  input: { backgroundColor: '#F8FAF9', borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, color: colors.navy, fontSize: 15 },
  button: { backgroundColor: colors.teal, borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 16 },
  buttonSecondary: { backgroundColor: '#E7EFED' },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { color: colors.white, fontWeight: '900', fontSize: 13 },
  buttonSecondaryText: { color: colors.navy },
  error: { color: colors.red, fontSize: 12, lineHeight: 18, marginTop: 14 },
  small: { color: '#8A999F', fontSize: 10, lineHeight: 15, marginTop: 18 },
  footer: { textAlign: 'center', color: '#98A7AD', fontSize: 10, marginTop: 28, letterSpacing: 1 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#D9F1ED', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.navy, fontSize: 18, fontWeight: '900' },
  hero: { backgroundColor: colors.navy, padding: 22, borderRadius: 22, marginBottom: 24 },
  heroTitle: { color: colors.white, fontSize: 24, lineHeight: 30, fontWeight: '900' },
  heroText: { color: '#C4D3D8', fontSize: 13, lineHeight: 20, marginTop: 9 },
  sectionTitle: { color: colors.navy, fontSize: 17, fontWeight: '900', marginTop: 16, marginBottom: 12 },
  statCard: { backgroundColor: colors.white, borderRadius: 16, padding: 18, marginBottom: 8 },
  statNumber: { color: colors.navy, fontSize: 30, fontWeight: '900' },
  statLabel: { color: colors.muted, fontSize: 12, marginTop: 3 },
  notice: { backgroundColor: colors.amber, padding: 17, borderRadius: 15, marginBottom: 20 },
  noticeTitle: { color: '#755100', fontWeight: '900', fontSize: 14 },
  panel: { backgroundColor: colors.white, padding: 18, borderRadius: 16, marginBottom: 18 },
  panelTitle: { color: colors.navy, fontSize: 17, fontWeight: '900' },
  rolePill: { alignSelf: 'flex-start', overflow: 'hidden', color: colors.teal, backgroundColor: '#E2F5F1', borderRadius: 7, paddingHorizontal: 9, paddingVertical: 5, fontSize: 9, fontWeight: '900', marginTop: 12 },
  vehicleRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  vehicleOption: { flex: 1, borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 11, alignItems: 'center', backgroundColor: colors.white },
  vehicleSelected: { borderColor: colors.teal, backgroundColor: '#E2F5F1' },
  vehicleText: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  vehicleTextSelected: { color: colors.navy },
  empty: { alignItems: 'center', padding: 28, backgroundColor: colors.white, borderRadius: 16, marginTop: 18 },
  emptyTitle: { color: colors.navy, fontSize: 15, fontWeight: '900' },
  deliveryCard: { backgroundColor: colors.white, padding: 16, borderRadius: 15, marginTop: 12, borderWidth: 1, borderColor: colors.line },
  map: { height: 250, borderRadius: 14, marginTop: 14, overflow: 'hidden' },
  quoteCard: { backgroundColor: colors.white, padding: 18, borderRadius: 16, marginTop: 18, borderWidth: 1, borderColor: '#B8E4DC' },
  quoteAmount: { color: colors.navy, fontSize: 30, fontWeight: '900', marginTop: 10 },
  actionRow: { flexDirection: 'row', gap: 8 },
  actionFlex: { flex: 1 },
  deliveryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reference: { color: colors.teal, fontSize: 11, fontWeight: '900' },
  fare: { color: colors.navy, fontSize: 13, fontWeight: '900' },
  route: { color: colors.ink, fontSize: 13, fontWeight: '700', marginTop: 12 },
  routeMuted: { color: colors.muted, fontSize: 12, marginTop: 5 },
  status: { color: colors.teal, fontSize: 11, fontWeight: '900', marginTop: 12 },
  bottomNav: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 18, marginTop: 28, borderTopWidth: 1, borderTopColor: colors.line },
  navItem: { padding: 9 },
  navText: { color: '#7B8C92', fontWeight: '800', fontSize: 12 },
  navActive: { color: colors.teal },
  muted: { color: colors.muted, fontSize: 12 },
});
