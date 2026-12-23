import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import Svg, { Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '../../../components/layout';
import { AppText, Icon, IconButton, SegmentedControl, Skeleton, SkeletonScreen, type IconName } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import { formatPrice } from '../../../utils';
import type { RootStackParamList } from '../../../navigation/types';
import type { CustomerOrder } from '../customerOrder';
import { kitchenNotice, kitchenStatusLabel } from '../orderProgress';
import { customerFlow, orderText, type OrderFlow } from '../orderFlow';
import {
  hasScene,
  TABLE_STAGES,
  tableTrackingHero,
  TRACKING_STAGES,
  trackingHero,
  type TableStage,
  type TrackingHero,
  type TrackingStage,
} from '../orderTracking';
import { CancelReason } from '../components/MyOrderCard';
import { DineInScene } from '../components/DineInScene';
import { StageScene } from '../components/StageScene';
import { useCustomerOrder } from '../useCustomerOrder';
import { t } from '../../../i18n/setup';

/**
 * The live order, as the web's tracking sheet: where it is (Kitchen, Packed,
 * Rider, Done; a self checkout order at a table, Placed, Preparing, Ready), moved on by the order
 * hubs while open, and what was ordered. A shop's order is worded for a shop
 * (orderFlow): picked, not cooked.
 */

const STAGE_ICON: Record<TrackingStage, IconName> = {
  preparing: 'clock',
  ready: 'bag',
  handedOver: 'bike',
  delivered: 'check',
};

/** What the hero's picture says under its icon. */
const heroCaption = (hero: TrackingHero, flow: OrderFlow): string => {
  switch (hero.stage) {
    case 'preparing':
      return orderText('tracking.kitchenWorking', flow);
    case 'ready':
      return t('tracking.packedReady');
    case 'handedOver':
      return t('tracking.etaUnknown');
    default:
      return t('headings.tracking.delivered');
  }
};

const badgeLabel = (hero: TrackingHero, flow: OrderFlow): string =>
  hero.badge === 'handoff' ? kitchenStatusLabel('Out for delivery') : orderText(`tracking.badge.${hero.badge}`, flow);

const TABLE_STAGE_ICON: Record<TableStage, IconName> = { placed: 'check', preparing: 'clock', ready: 'bell' };

/** What a self checkout (table) order's live order says at each stage. */
const TABLE_COPY: Record<TableStage, { stage: () => string; badge: () => string; title: () => string; desc: () => string }> = {
  placed: {
    stage: () => t('orders.status.placed'),
    badge: () => t('checkout.scenario.tablePlaced.badge'),
    title: () => t('checkout.scenario.tablePlaced.title'),
    desc: () => t('checkout.scenario.tablePlaced.text'),
  },
  preparing: {
    stage: () => kitchenStatusLabel('Preparing'),
    badge: () => t('tracking.badge.kitchen'),
    title: () => t('orders.card.preparing'),
    desc: () => t('tracking.desc.preparing'),
  },
  ready: {
    stage: () => kitchenStatusLabel('Ready'),
    badge: () => kitchenStatusLabel('Ready'),
    title: () => t('orders.card.ready'),
    desc: () => t('app.dineIn.liveReadyText'),
  },
};

type Tab = 'order' | 'details';
const TABS: readonly Tab[] = ['order', 'details'];
const tabLabel = (tab: Tab) => (tab === 'order' ? t('tracking.order') : t('restaurantPage.details'));

export function LiveOrderScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<RootStackParamList, 'LiveOrder'>>();
  const { order, view } = useCustomerOrder(params.orderKey);
  const [tab, setTab] = useState<Tab>('order');

  return (
    <Screen edges={['bottom']} statusBarStyle="light-content">
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.headerBar}>
          <IconButton name="close" accessibilityLabel={t('checkout.close')} onPress={navigation.goBack} />
          <View style={styles.headerTitle}>
            <AppText variant="eyebrow" color="accentBright">
              BUZZTILL
            </AppText>
            <View style={styles.liveRow}>
              <View style={styles.liveDot} />
              <AppText variant="h3" color="textInverse">
                {t('headings.tracking.liveOrder')}
              </AppText>
            </View>
          </View>
        </View>
        {order ? (
          <View style={styles.headerFacts}>
            <View style={styles.flex}>
              <AppText variant="label" color="textSubtle" style={styles.upper}>
                {t('tracking.orderingFrom')}
              </AppText>
              <AppText variant="bodyStrong" color="textInverse" numberOfLines={1}>
                {order.restaurant ?? '—'}
              </AppText>
            </View>
            <View style={styles.alignEnd}>
              <AppText variant="label" color="textSubtle" style={styles.upper}>
                {t('tracking.order')}
              </AppText>
              <AppText variant="bodyStrong" color="textInverse">
                {order.receiptCode}
              </AppText>
            </View>
          </View>
        ) : null}
      </View>

      {view === 'loading' ? (
        <LiveOrderSkeleton />
      ) : !order ? (
        <View style={styles.content}>
          <AppText variant="body" color="textMuted">
            {t('app.orders.unavailable')}
          </AppText>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {order.status === 'Cancelled' && !order.waiting ? (
            <CancelledHero order={order} />
          ) : order.table ? (
            <TableHero order={order} />
          ) : (
            <Hero order={order} />
          )}

          <View style={styles.card}>
            <SegmentedControl options={TABS} value={tab} onChange={setTab} getLabel={tabLabel} />
            {tab === 'order' ? <OrderTab order={order} /> : <DetailsTab order={order} />}
          </View>

          {order.table ? null : (
            <View style={styles.fresh}>
              <Icon name="leaf" size={14} color={colors.success} />
              <AppText variant="label" color="textMuted" style={styles.upper}>
                {orderText('tracking.deliveredFresh', customerFlow(order))}
              </AppText>
            </View>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

function Hero({ order }: { order: CustomerOrder }) {
  const hero = trackingHero(order.status);
  const flow = customerFlow(order);
  const done = hero.stage === 'delivered';
  const calm = done || hero.stage === 'ready';
  return (
    <View style={[styles.card, styles.hero]}>
      {hasScene(hero.stage) ? (
        <View style={[styles.picture, styles.pictureScene]}>
          <StageScene stage={hero.stage} label={heroCaption(hero, flow)} flow={flow} />
        </View>
      ) : (
        <View style={styles.picture}>
          <View style={styles.pictureIcon}>
            <Icon name={STAGE_ICON[hero.stage]} size={34} color={colors.accentPressed} />
          </View>
          <AppText variant="captionStrong" align="center">
            {heroCaption(hero, flow)}
          </AppText>
        </View>
      )}

      <View style={styles.heroRow}>
        <Gauge progress={hero.progress} label={done ? t('tracking.gaugeDelivered') : t('tracking.gaugeSoon')} />
        <View style={styles.heroCopy}>
          <View style={[styles.badge, calm ? styles.badgeCalm : styles.badgeBusy]}>
            <View style={[styles.badgeDot, { backgroundColor: calm ? colors.success : colors.accent }]} />
            <AppText variant="label" color={calm ? 'success' : 'accentPressed'} style={styles.upper}>
              {badgeLabel(hero, flow)}
            </AppText>
          </View>
          <AppText variant="h2">{orderText(`headings.tracking.${hero.title}`, flow)}</AppText>
          <AppText variant="caption" color="textMuted">
            {orderText(`tracking.desc.${hero.desc}`, flow)}
          </AppText>
        </View>
      </View>

      <StageBar
        stages={TRACKING_STAGES.map(stage => ({
          key: stage,
          icon: STAGE_ICON[stage],
          label: orderText(`tracking.stage.${stage}`, flow),
        }))}
        index={hero.index}
        done={done}
      />
    </View>
  );
}

/** A self checkout (table) order's hero: the plate's story, and Placed, Preparing, Ready. */
function TableHero({ order }: { order: CustomerOrder }) {
  const hero = tableTrackingHero(order.status, order.waiting);
  const done = hero.done;
  const calm = hero.stage !== 'preparing';
  const copy = TABLE_COPY[hero.stage];
  return (
    <View style={[styles.card, styles.hero]}>
      <View style={[styles.picture, styles.pictureScene]}>
        <DineInScene stage={hero.stage} label={copy.title()} />
      </View>

      <View style={styles.heroRow}>
        <Gauge
          progress={hero.progress}
          label={done ? kitchenStatusLabel('Ready').toLocaleUpperCase() : t('tracking.gaugeSoon')}
        />
        <View style={styles.heroCopy}>
          <View style={[styles.badge, calm ? styles.badgeCalm : styles.badgeBusy]}>
            <View style={[styles.badgeDot, { backgroundColor: calm ? colors.success : colors.accent }]} />
            <AppText variant="label" color={calm ? 'success' : 'accentPressed'} style={styles.upper}>
              {copy.badge()}
            </AppText>
          </View>
          <AppText variant="h2">{copy.title()}</AppText>
          <AppText variant="caption" color="textMuted">
            {copy.desc()}
          </AppText>
        </View>
      </View>

      <StageBar
        stages={TABLE_STAGES.map(stage => ({ key: stage, icon: TABLE_STAGE_ICON[stage], label: TABLE_COPY[stage].stage() }))}
        index={hero.index}
        done={done}
      />
    </View>
  );
}

function CancelledHero({ order }: { order: CustomerOrder }) {
  const notice = kitchenNotice('Cancelled', undefined, customerFlow(order));
  return (
    <View style={[styles.card, styles.hero]}>
      <View style={[styles.picture, styles.pictureCancelled]}>
        <View style={styles.pictureIcon}>
          <Icon name="close" size={34} color={colors.danger} />
        </View>
      </View>
      <AppText variant="h2">{notice.title}</AppText>
      {order.reason ? (
        <CancelReason reason={order.reason} />
      ) : (
        <AppText variant="caption" color="textMuted">
          {notice.message}
        </AppText>
      )}
    </View>
  );
}

const GAUGE = 104;
const STROKE = 9;

/** How far round the order is, as the web's gauge. */
function Gauge({ progress, label }: { progress: number; label: string }) {
  const radius = (GAUGE - STROKE) / 2;
  const length = 2 * Math.PI * radius;
  return (
    <View style={styles.gauge} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }}>
      <Svg width={GAUGE} height={GAUGE}>
        <Circle cx={GAUGE / 2} cy={GAUGE / 2} r={radius} stroke={colors.surfaceMuted} strokeWidth={STROKE} fill="none" />
        <Circle
          cx={GAUGE / 2}
          cy={GAUGE / 2}
          r={radius}
          stroke={colors.accent}
          strokeWidth={STROKE}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${length} ${length}`}
          strokeDashoffset={length * (1 - progress / 100)}
          transform={`rotate(-90 ${GAUGE / 2} ${GAUGE / 2})`}
        />
      </Svg>
      <View style={styles.gaugeLabel}>
        <AppText variant="label" color="textMuted" align="center">
          {label}
        </AppText>
      </View>
    </View>
  );
}

type StageItem = { key: string; icon: IconName; label: string };

/** Kitchen → Packed → Rider → Done, or at a table Placed → Preparing → Ready. */
function StageBar({ stages, index, done }: { stages: readonly StageItem[]; index: number; done: boolean }) {
  return (
    <View style={styles.stages}>
      {stages.map((stage, position) => {
        const passed = position < index || done;
        const current = position === index && !done;
        return (
          <React.Fragment key={stage.key}>
            <View style={styles.stage}>
              <View style={[styles.stageDot, passed ? styles.stagePassed : current ? styles.stageCurrent : styles.stageTodo]}>
                <Icon
                  name={passed ? 'check' : stage.icon}
                  size={15}
                  color={passed ? colors.textInverse : current ? colors.text : colors.textSubtle}
                />
              </View>
              <AppText variant="label" color={passed || current ? 'text' : 'textSubtle'} align="center" numberOfLines={2}>
                {stage.label}
              </AppText>
            </View>
            {position < stages.length - 1 ? (
              <View style={[styles.stageLine, (position < index || done) && styles.stageLinePassed]} />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const subtotalOf = (order: CustomerOrder) => order.items.reduce((sum, item) => sum + item.price - item.discount, 0);

function OrderTab({ order }: { order: CustomerOrder }) {
  return (
    <View style={styles.tabBody}>
      {order.items.map(item => (
        <View key={item.id} style={styles.row}>
          <View style={styles.qty}>
            <AppText variant="captionStrong">{item.quantity}×</AppText>
          </View>
          <View style={styles.flex}>
            <AppText variant="body" numberOfLines={2}>
              {item.name}
            </AppText>
            {item.status && item.status !== order.status ? (
              <AppText variant="caption" color="textAccent">
                {kitchenStatusLabel(item.status)}
              </AppText>
            ) : null}
          </View>
          <AppText variant="price">{formatPrice(item.price - item.discount)}</AppText>
        </View>
      ))}
      <View style={styles.divider} />
      {/* Served at the table: there is no delivery to charge for. */}
      {order.table ? null : (
        <Line label={t('orders.deliveryFee')} value={order.deliveryFee > 0 ? formatPrice(order.deliveryFee) : t('orders.free')} />
      )}
      <Line label={t('checkout.total')} value={formatPrice(order.total)} emphasis />
    </View>
  );
}

function DetailsTab({ order }: { order: CustomerOrder }) {
  const where = order.table ?? order.address;
  return (
    <View style={styles.tabBody}>
      {where ? (
        <View style={styles.detail}>
          <Icon name={order.table ? 'store' : 'pin'} size={16} color={colors.accentPressed} />
          <View style={styles.flex}>
            <AppText variant="label" color="textMuted" style={styles.upper}>
              {order.table ? t('reservationPage.tableLabel') : t('checkout.deliveryAddress')}
            </AppText>
            <AppText variant="body">{where}</AppText>
          </View>
        </View>
      ) : null}
      <View style={styles.detail}>
        <Icon name="card" size={16} color={colors.accentPressed} />
        <View style={styles.flex}>
          <AppText variant="label" color="textMuted" style={styles.upper}>
            {t('tracking.paymentMethod')}
          </AppText>
          <AppText variant="body">{order.payment ?? '—'}</AppText>
        </View>
      </View>
      <View style={styles.divider} />
      <Line label={t('checkout.subtotal')} value={formatPrice(subtotalOf(order))} />
      {order.table ? null : (
        <Line label={t('restaurantPage.delivery')} value={order.deliveryFee > 0 ? formatPrice(order.deliveryFee) : t('orders.free')} />
      )}
      <Line label={t('checkout.total')} value={formatPrice(order.total)} emphasis />
    </View>
  );
}

function Line({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <View style={styles.line}>
      <AppText variant={emphasis ? 'h3' : 'body'} color={emphasis ? 'text' : 'textMuted'}>
        {label}
      </AppText>
      <AppText variant={emphasis ? 'priceLarge' : 'price'}>{value}</AppText>
    </View>
  );
}

function LiveOrderSkeleton() {
  return (
    <SkeletonScreen style={styles.content}>
      <View style={[styles.card, styles.hero]}>
        <Skeleton height={120} radius={radii.lg} />
        <View style={styles.heroRow}>
          <Skeleton width={GAUGE} height={GAUGE} radius={radii.pill} />
          <View style={styles.heroCopy}>
            <Skeleton width={110} height={20} radius={radii.pill} />
            <Skeleton width="80%" height={22} />
            <Skeleton width="90%" height={14} />
          </View>
        </View>
        <Skeleton height={48} radius={radii.lg} />
      </View>
      <View style={styles.card}>
        <Skeleton height={40} radius={radii.lg} />
        <Skeleton width="70%" height={16} />
        <Skeleton width="50%" height={16} />
      </View>
    </SkeletonScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  upper: { textTransform: 'uppercase' },
  alignEnd: { alignItems: 'flex-end' },

  header: {
    paddingHorizontal: SCREEN_GUTTER,
    paddingBottom: spacing.lg,
    gap: spacing.lg,
    backgroundColor: colors.primary,
    borderBottomLeftRadius: radii.xxl,
    borderBottomRightRadius: radii.xxl,
  },
  headerBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerTitle: { flex: 1 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  liveDot: { width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.accentBright },
  headerFacts: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.lg },

  content: { padding: SCREEN_GUTTER, paddingBottom: spacing.huge, gap: spacing.lg },
  card: { padding: spacing.lg, gap: spacing.lg, ...surfaces.card },

  hero: { gap: spacing.lg },
  picture: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    borderRadius: radii.xl,
    backgroundColor: colors.accentSurface,
  },
  pictureScene: { paddingVertical: spacing.sm, overflow: 'hidden' },
  pictureCancelled: { backgroundColor: colors.dangerSurface },
  pictureIcon: {
    width: 68,
    height: 68,
    borderRadius: radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  heroCopy: { flex: 1, gap: spacing.xs, alignItems: 'flex-start' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radii.pill,
  },
  badgeBusy: { backgroundColor: colors.accentSoft },
  badgeCalm: { backgroundColor: colors.successSurface },
  badgeDot: { width: 6, height: 6, borderRadius: radii.pill },

  gauge: { width: GAUGE, height: GAUGE },
  gaugeLabel: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },

  stages: { flexDirection: 'row', alignItems: 'flex-start' },
  stage: { alignItems: 'center', gap: spacing.xs, width: 56 },
  stageDot: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  stagePassed: { backgroundColor: colors.primary, borderColor: colors.primary },
  stageCurrent: { backgroundColor: colors.accentBright, borderColor: colors.accentSoft, borderWidth: 4 },
  stageTodo: { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
  stageLine: {
    flex: 1,
    height: 2,
    marginTop: 16,
    marginHorizontal: -spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
  },
  stageLinePassed: { backgroundColor: colors.primary },

  tabBody: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  qty: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSurface,
  },
  detail: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.xs },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginVertical: spacing.xs },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },

  fresh: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
