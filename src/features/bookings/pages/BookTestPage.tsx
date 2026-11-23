import { Check, Clock, MapPin, Package, Truck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';

import {
  Badge,
  Button,
  ButtonLink,
  ErrorState,
  Skeleton,
  TextField,
  Textarea,
  useToast,
} from '@/components/ui';
import { useIdentity } from '@/features/auth/hooks/useIdentity';
import { usePublicLabCatalogue, usePublicLabPackages } from '@/features/discovery/hooks';
import { useGeolocation } from '@/features/discovery/useGeolocation';
import { toAppError } from '@/lib/errors';
import { formatPaise, formatSlot } from '@/lib/format';
import { usePageMeta } from '@/lib/seo';

import {
  addDays,
  bookingFormSchema,
  kolkataDate,
  newClientRequestId,
  slotsForWindow,
  toCreateBookingPayload,
  type BookingItemSelection,
} from '../schemas';
import { useBookingLab, useCreateBooking } from '../hooks';

type Selection = Pick<BookingItemSelection, 'itemType' | 'id' | 'quantity'>;

type SelectionRow = BookingItemSelection & {
  pricePaise: number;
  homeCollectionAvailable: boolean;
};

type FormState = {
  collectionType: 'walk_in' | 'home_collection';
  scheduledDate: string;
  scheduledSlot: string;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  addressLine: string;
  addressLocality: string;
  addressCity: string;
  addressPincode: string;
  addressLatitude: number | null;
  addressLongitude: number | null;
  notes: string;
};

type FieldErrors = Partial<Record<keyof FormState | 'items', string>>;

const STEPS = ['Tests & slot', 'Your details', 'Review'] as const;

function initialForm(): FormState {
  const today = kolkataDate();
  return {
    collectionType: 'walk_in',
    scheduledDate: addDays(today, 1),
    scheduledSlot: '',
    patientName: '',
    patientPhone: '',
    patientEmail: '',
    addressLine: '',
    addressLocality: '',
    addressCity: 'Indore',
    addressPincode: '',
    addressLatitude: null,
    addressLongitude: null,
    notes: '',
  };
}

function selectionKey(selection: Selection): string {
  return `${selection.itemType}:${selection.id}`;
}

export function BookTestPage() {
  const { labId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { profile } = useIdentity();
  const geo = useGeolocation();

  const labQuery = useBookingLab(labId);
  const catalogue = usePublicLabCatalogue(labId);
  const packages = usePublicLabPackages(labId);
  const createBooking = useCreateBooking();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(initialForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const requestId = useRef(newClientRequestId());

  const [selected, setSelected] = useState<Record<string, Selection>>(() => {
    const initial: Record<string, Selection> = {};
    const test = params.get('test');
    const pack = params.get('package');
    if (test) initial[`test:${test}`] = { itemType: 'test', id: test, quantity: 1 };
    if (pack) initial[`package:${pack}`] = { itemType: 'package', id: pack, quantity: 1 };
    return initial;
  });

  const offers = useMemo(() => catalogue.data ?? [], [catalogue.data]);
  const packageRows = useMemo(() => packages.data ?? [], [packages.data]);

  const selectionRows = useMemo<SelectionRow[]>(() => {
    const rows: SelectionRow[] = [];

    for (const selection of Object.values(selected)) {
      if (selection.itemType === 'test') {
        const offer = offers.find((row) => row.diagnostic_test_id === selection.id);
        if (offer) {
          rows.push({
            ...selection,
            name: offer.test_name,
            pricePaise: offer.price_paise,
            homeCollectionAvailable: offer.home_collection_available,
          });
        }
      } else {
        const pack = packageRows.find((row) => row.package.id === selection.id);
        if (pack) {
          rows.push({
            ...selection,
            name: pack.package.name,
            pricePaise: pack.package.price_paise,
            homeCollectionAvailable: pack.package.home_collection_available,
          });
        }
      }
    }

    return rows;
  }, [selected, offers, packageRows]);

  const laboratory = labQuery.data?.laboratory;
  const today = kolkataDate();
  const minDate = addDays(today, 1);
  const maxDate = addDays(today, 30);

  const homeAllowed = Boolean(
    laboratory?.home_collection_available &&
    selectionRows.length > 0 &&
    selectionRows.every((row) => row.homeCollectionAvailable),
  );

  const weekday = useMemo(
    () => new Date(`${form.scheduledDate}T12:00:00Z`).getUTCDay(),
    [form.scheduledDate],
  );
  const hoursForDay = labQuery.data?.hours.find((row) => row.day_of_week === weekday);
  const slots = useMemo(() => {
    if (!hoursForDay || hoursForDay.is_closed || !hoursForDay.opens_at || !hoursForDay.closes_at) {
      return [];
    }
    return slotsForWindow(hoursForDay.opens_at, hoursForDay.closes_at);
  }, [hoursForDay]);
  const slotKey = slots.join(',');

  useEffect(() => {
    if (!profile) return;
    setForm((current) => ({
      ...current,
      patientName: current.patientName || profile.full_name,
      patientPhone: current.patientPhone || profile.phone || '',
      patientEmail: current.patientEmail || profile.email,
    }));
  }, [profile]);

  useEffect(() => {
    if (geo.coordinates) {
      setForm((current) => ({
        ...current,
        addressLatitude: geo.coordinates!.lat,
        addressLongitude: geo.coordinates!.lng,
      }));
    }
  }, [geo.coordinates]);

  useEffect(() => {
    if (form.collectionType === 'home_collection' && !homeAllowed) {
      setForm((current) => ({ ...current, collectionType: 'walk_in' }));
    }
  }, [form.collectionType, homeAllowed]);

  useEffect(() => {
    if (slotKey && !slots.includes(form.scheduledSlot)) {
      setForm((current) => ({ ...current, scheduledSlot: slots[0] ?? '' }));
    } else if (!slotKey && form.scheduledSlot) {
      setForm((current) => ({ ...current, scheduledSlot: '' }));
    }
  }, [slotKey, slots, form.scheduledSlot]);

  usePageMeta({
    title: 'Book a diagnostic test',
    description: 'Request a diagnostic test appointment at a verified laboratory in Indore.',
    canonicalPath: labId ? `/book/${labId}` : '/book',
    noindex: true,
  });

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function toggle(selection: Selection) {
    const key = selectionKey(selection);
    setSelected((current) => {
      const next = { ...current };
      if (next[key]) delete next[key];
      else next[key] = selection;
      return next;
    });
    setErrors((current) => ({ ...current, items: undefined }));
  }

  function parseForm() {
    if (!labId) return null;

    const parsed = bookingFormSchema.safeParse({
      ...form,
      labId,
      items: selectionRows,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path[0];
        if (typeof path === 'string' && path in form) {
          nextErrors[path as keyof FormState] = issue.message;
        } else if (path === 'items') {
          nextErrors.items = issue.message;
        }
      }
      setErrors(nextErrors);
      setFormError(null);
      return null;
    }

    setErrors({});
    setFormError(null);
    return parsed.data;
  }

  function continueToDetails() {
    if (selectionRows.length === 0) {
      setErrors({ items: 'Choose at least one test or package.' });
      return;
    }
    if (!form.scheduledSlot) {
      setErrors({ scheduledSlot: 'Choose an available time slot.' });
      return;
    }
    setErrors({});
    setStep(1);
  }

  function continueToReview() {
    if (!form.patientName.trim() || !form.patientPhone.trim()) {
      setErrors({
        patientName: form.patientName.trim() ? undefined : 'Enter your full name.',
        patientPhone: form.patientPhone.trim() ? undefined : 'Enter your phone number.',
      });
      return;
    }
    if (
      form.collectionType === 'home_collection' &&
      (!form.addressLine.trim() ||
        !form.addressLocality.trim() ||
        !/^[1-9][0-9]{5}$/.test(form.addressPincode) ||
        form.addressLatitude === null ||
        form.addressLongitude === null)
    ) {
      setErrors({
        addressLine: form.addressLine.trim() ? undefined : 'Enter your address.',
        addressLocality: form.addressLocality.trim() ? undefined : 'Enter your locality.',
        addressPincode: /^[1-9][0-9]{5}$/.test(form.addressPincode)
          ? undefined
          : 'Enter a valid 6-digit pincode.',
        addressLatitude:
          form.addressLatitude === null
            ? 'Use my location so we can check the collection radius.'
            : undefined,
      });
      return;
    }
    setErrors({});
    setStep(2);
  }

  async function submit() {
    const values = parseForm();
    if (!values) return;

    try {
      const result = await createBooking.mutateAsync(
        toCreateBookingPayload(values, requestId.current),
      );
      toast({
        title: result.duplicate ? 'This booking was already submitted' : 'Booking request sent',
        variant: 'success',
      });
      await navigate(`/bookings/${result.booking_id}`, { replace: true });
    } catch (error) {
      setFormError(toAppError(error).message);
    }
  }

  if (!labId) {
    return (
      <div className="container-page max-w-2xl py-16">
        <ErrorState
          title="Laboratory is missing"
          description="Open a booking link from a laboratory profile."
        />
      </div>
    );
  }

  if (labQuery.isLoading) {
    return (
      <div className="container-page flex flex-col gap-4 py-10">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-6 w-96" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (labQuery.isError || !laboratory || laboratory.status !== 'verified') {
    return (
      <div className="container-page max-w-2xl py-16">
        <ErrorState
          title="Booking is not available at this laboratory"
          description="Only verified, active laboratories accept booking requests on LabScout."
          onRetry={() => void labQuery.refetch()}
        />
        <p className="mt-4 text-center">
          <Link
            to="/laboratories"
            className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Browse verified laboratories
          </Link>
        </p>
      </div>
    );
  }

  const subtotal = selectionRows.reduce((sum, row) => sum + row.pricePaise * row.quantity, 0);
  const homeFee =
    form.collectionType === 'home_collection' ? laboratory.home_collection_fee_paise : 0;
  const estimatedTotal = subtotal + homeFee;

  return (
    <div className="bg-canvas">
      <div className="container-page flex max-w-4xl flex-col gap-6 py-8">
        <div className="flex flex-col gap-2">
          <Link
            to={laboratory.slug ? `/laboratories/${laboratory.slug}` : '/laboratories'}
            className="w-fit text-xs font-medium text-ink-500 hover:text-ink-800"
          >
            ← Back to laboratory profile
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900 sm:text-3xl">
            Book at {laboratory.name}
          </h1>
          <p className="text-sm leading-relaxed text-ink-600">
            Send a booking request to the laboratory. It stays pending until the laboratory confirms
            it. LabScout does not collect payment in this release.
          </p>
        </div>

        <nav aria-label="Booking steps">
          <ol className="flex flex-wrap gap-2">
            {STEPS.map((label, index) => (
              <li key={label}>
                <span
                  aria-current={index === step ? 'step' : undefined}
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${
                    index === step
                      ? 'bg-brand-700 text-white'
                      : index < step
                        ? 'bg-brand-50 text-brand-800'
                        : 'bg-ink-100 text-ink-600'
                  }`}
                >
                  <span className="tabular-nums">
                    {index < step ? <Check className="size-3" /> : index + 1}
                  </span>
                  {label}
                </span>
              </li>
            ))}
          </ol>
        </nav>

        {formError ? (
          <p
            role="alert"
            className="rounded-lg border border-danger-200 bg-danger-50 p-3 text-sm text-danger-800"
          >
            {formError}
          </p>
        ) : null}

        <div className="flex flex-col gap-4 rounded-card border border-ink-200 bg-surface p-5 shadow-card">
          {step === 0 ? (
            <>
              <section>
                <h2 className="text-base font-semibold text-ink-900">
                  1. Choose tests or a package
                </h2>
                <p className="mt-1 text-xs text-ink-500">
                  Prices shown are the laboratory&apos;s published prices. The booking total is
                  recalculated when you submit.
                </p>

                {errors.items ? (
                  <p role="alert" className="mt-2 text-xs font-medium text-danger-700">
                    {errors.items}
                  </p>
                ) : null}

                {catalogue.isLoading || packages.isLoading ? (
                  <Skeleton className="mt-3 h-40 w-full" />
                ) : catalogue.isError || packages.isError ? (
                  <div className="mt-3">
                    <ErrorState
                      title="The price list could not load"
                      description="Retry before choosing tests."
                      onRetry={() => {
                        void catalogue.refetch();
                        void packages.refetch();
                      }}
                    />
                  </div>
                ) : (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {offers.map((offer) => {
                      const selection: Selection = {
                        itemType: 'test',
                        id: offer.diagnostic_test_id,
                        quantity: 1,
                      };
                      const checked = Boolean(selected[selectionKey(selection)]);
                      return (
                        <label
                          key={offer.offer_id}
                          className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${
                            checked ? 'border-brand-500 bg-brand-50' : 'border-ink-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5 size-4 accent-brand-700"
                            checked={checked}
                            onChange={() => toggle(selection)}
                          />
                          <span className="flex flex-col gap-1">
                            <span className="font-medium text-ink-900">{offer.test_name}</span>
                            <span className="text-xs text-ink-500">
                              {formatPaise(offer.price_paise)} · {offer.category_name}
                            </span>
                            {offer.home_collection_available ? (
                              <span className="text-xs text-ink-500">
                                Home collection available
                              </span>
                            ) : null}
                          </span>
                        </label>
                      );
                    })}

                    {packageRows.map(({ package: pack }) => {
                      const selection: Selection = {
                        itemType: 'package',
                        id: pack.id,
                        quantity: 1,
                      };
                      const checked = Boolean(selected[selectionKey(selection)]);
                      return (
                        <label
                          key={pack.id}
                          className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${
                            checked ? 'border-brand-500 bg-brand-50' : 'border-ink-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5 size-4 accent-brand-700"
                            checked={checked}
                            onChange={() => toggle(selection)}
                          />
                          <span className="flex flex-col gap-1">
                            <span className="inline-flex items-center gap-1.5 font-medium text-ink-900">
                              <Package className="size-3.5 text-brand-700" aria-hidden="true" />
                              {pack.name}
                            </span>
                            <span className="text-xs text-ink-500">
                              {formatPaise(pack.price_paise)}
                            </span>
                            {pack.home_collection_available ? (
                              <span className="text-xs text-ink-500">
                                Home collection available
                              </span>
                            ) : null}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="border-t border-ink-100 pt-4">
                <h2 className="text-base font-semibold text-ink-900">
                  2. Choose collection and time
                </h2>

                <fieldset className="mt-3">
                  <legend className="text-sm font-medium text-ink-800">Collection type</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <label
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                        form.collectionType === 'walk_in'
                          ? 'border-brand-500 bg-brand-50'
                          : 'border-ink-200'
                      }`}
                    >
                      <input
                        type="radio"
                        name="collection"
                        className="accent-brand-700"
                        checked={form.collectionType === 'walk_in'}
                        onChange={() => setField('collectionType', 'walk_in')}
                      />
                      Walk in to the lab
                    </label>
                    <label
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                        form.collectionType === 'home_collection' && homeAllowed
                          ? 'border-brand-500 bg-brand-50'
                          : 'border-ink-200 opacity-60'
                      }`}
                    >
                      <input
                        type="radio"
                        name="collection"
                        className="accent-brand-700"
                        checked={form.collectionType === 'home_collection'}
                        disabled={!homeAllowed}
                        onChange={() => setField('collectionType', 'home_collection')}
                      />
                      <Truck className="size-4" aria-hidden="true" />
                      Home collection
                    </label>
                  </div>
                  {!homeAllowed ? (
                    <p className="mt-1 text-xs text-ink-500">
                      Available when the lab and every selected item support home collection.
                    </p>
                  ) : null}
                </fieldset>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <TextField
                    label="Preferred date"
                    type="date"
                    min={minDate}
                    max={maxDate}
                    value={form.scheduledDate}
                    onChange={(event) => setField('scheduledDate', event.target.value)}
                  />
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-ink-800">Preferred hour (IST)</span>
                    {slots.length === 0 ? (
                      <p className="rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-800">
                        The laboratory is closed on this day.
                      </p>
                    ) : (
                      <div
                        className="flex flex-wrap gap-2"
                        role="group"
                        aria-label="Available time slots"
                      >
                        {slots.map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            aria-pressed={form.scheduledSlot === slot}
                            onClick={() => setField('scheduledSlot', slot)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                              form.scheduledSlot === slot
                                ? 'border-brand-600 bg-brand-700 text-white'
                                : 'border-ink-200 text-ink-700 hover:bg-ink-50'
                            }`}
                          >
                            {formatSlot(slot)}
                          </button>
                        ))}
                      </div>
                    )}
                    {errors.scheduledSlot ? (
                      <p role="alert" className="text-xs font-medium text-danger-700">
                        {errors.scheduledSlot}
                      </p>
                    ) : null}
                  </div>
                </div>

                {homeFee > 0 && form.collectionType === 'home_collection' ? (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-600">
                    <MapPin className="size-3.5 text-brand-700" aria-hidden="true" />
                    Home collection visit fee: {formatPaise(homeFee)}
                  </p>
                ) : null}
              </section>

              <div className="flex justify-end border-t border-ink-100 pt-4">
                <Button onClick={continueToDetails}>Continue to your details</Button>
              </div>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <section>
                <h2 className="text-base font-semibold text-ink-900">3. Patient details</h2>
                <p className="mt-1 text-xs text-ink-500">
                  The laboratory uses these details to contact you about the appointment.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <TextField
                    label="Full name"
                    required
                    value={form.patientName}
                    error={errors.patientName}
                    autoComplete="name"
                    onChange={(event) => setField('patientName', event.target.value)}
                  />
                  <TextField
                    label="Phone number"
                    required
                    type="tel"
                    value={form.patientPhone}
                    error={errors.patientPhone}
                    autoComplete="tel"
                    onChange={(event) => setField('patientPhone', event.target.value)}
                  />
                  <TextField
                    label="Email address"
                    type="email"
                    value={form.patientEmail}
                    error={errors.patientEmail}
                    autoComplete="email"
                    onChange={(event) => setField('patientEmail', event.target.value)}
                  />
                </div>
              </section>

              {form.collectionType === 'home_collection' ? (
                <section className="border-t border-ink-100 pt-4">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                    <Truck className="size-4 text-brand-700" aria-hidden="true" />
                    Collection address
                  </h2>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={geo.request}
                      isLoading={geo.status === 'requesting'}
                    >
                      Use my location
                    </Button>
                    {form.addressLatitude !== null && form.addressLongitude !== null ? (
                      <Badge tone="success">
                        <MapPin className="size-3" aria-hidden="true" />
                        Location added
                      </Badge>
                    ) : null}
                  </div>
                  {geo.message ? <p className="mt-1 text-xs text-ink-500">{geo.message}</p> : null}
                  {errors.addressLatitude ? (
                    <p role="alert" className="mt-1 text-xs font-medium text-danger-700">
                      {errors.addressLatitude}
                    </p>
                  ) : null}

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <TextField
                      label="Address line"
                      required
                      className="sm:col-span-2"
                      value={form.addressLine}
                      error={errors.addressLine}
                      autoComplete="street-address"
                      onChange={(event) => setField('addressLine', event.target.value)}
                    />
                    <TextField
                      label="Locality"
                      required
                      value={form.addressLocality}
                      error={errors.addressLocality}
                      onChange={(event) => setField('addressLocality', event.target.value)}
                    />
                    <TextField
                      label="City"
                      value={form.addressCity}
                      error={errors.addressCity}
                      onChange={(event) => setField('addressCity', event.target.value)}
                    />
                    <TextField
                      label="Pincode"
                      required
                      inputMode="numeric"
                      value={form.addressPincode}
                      error={errors.addressPincode}
                      autoComplete="postal-code"
                      onChange={(event) => setField('addressPincode', event.target.value)}
                    />
                  </div>
                </section>
              ) : null}

              <section className="border-t border-ink-100 pt-4">
                <Textarea
                  label="Notes for the laboratory (optional)"
                  value={form.notes}
                  error={errors.notes}
                  maxLength={1000}
                  placeholder="For example: fasting done, preferred report delivery…"
                  onChange={(event) => setField('notes', event.target.value)}
                />
              </section>

              <div className="flex justify-between border-t border-ink-100 pt-4">
                <Button variant="ghost" onClick={() => setStep(0)}>
                  Back
                </Button>
                <Button onClick={continueToReview}>Review booking</Button>
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <section>
                <h2 className="text-base font-semibold text-ink-900">Review your request</h2>
                <dl className="mt-3 divide-y divide-ink-100 text-sm">
                  <div className="flex flex-wrap justify-between gap-2 py-2">
                    <dt className="text-ink-500">Laboratory</dt>
                    <dd className="font-medium text-ink-900">{laboratory.name}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 py-2">
                    <dt className="text-ink-500">Collection</dt>
                    <dd className="text-ink-900">
                      {form.collectionType === 'home_collection' ? 'Home collection' : 'Walk-in'}
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 py-2">
                    <dt className="text-ink-500">Preferred slot</dt>
                    <dd className="text-ink-900">
                      {form.scheduledDate} · {formatSlot(form.scheduledSlot)}
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 py-2">
                    <dt className="text-ink-500">Patient</dt>
                    <dd className="text-ink-900">
                      {form.patientName} · {form.patientPhone}
                    </dd>
                  </div>
                  {form.collectionType === 'home_collection' ? (
                    <div className="flex flex-wrap justify-between gap-2 py-2">
                      <dt className="text-ink-500">Address</dt>
                      <dd className="max-w-md text-right text-ink-900">
                        {[
                          form.addressLine,
                          form.addressLocality,
                          form.addressCity,
                          form.addressPincode,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </dd>
                    </div>
                  ) : null}
                  {form.notes ? (
                    <div className="flex flex-wrap justify-between gap-2 py-2">
                      <dt className="text-ink-500">Notes</dt>
                      <dd className="max-w-md text-right text-ink-900">{form.notes}</dd>
                    </div>
                  ) : null}
                </dl>
              </section>

              <section className="rounded-lg border border-ink-200 bg-canvas p-4">
                <h3 className="text-sm font-semibold text-ink-900">Items</h3>
                <ul className="mt-2 divide-y divide-ink-100 text-sm">
                  {selectionRows.map((row) => (
                    <li key={selectionKey(row)} className="flex justify-between gap-3 py-2">
                      <span className="text-ink-800">
                        {row.name}
                        <span className="ml-1 text-xs text-ink-500">
                          ({row.itemType === 'test' ? 'test' : 'package'})
                        </span>
                      </span>
                      <span className="tabular-nums text-ink-900">
                        {formatPaise(row.pricePaise * row.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex justify-between border-t border-ink-200 pt-2 text-sm">
                  <span className="text-ink-600">Home collection fee</span>
                  <span className="tabular-nums text-ink-900">{formatPaise(homeFee)}</span>
                </div>
                <div className="mt-1 flex justify-between text-sm font-semibold">
                  <span className="text-ink-900">Estimated total</span>
                  <span className="tabular-nums text-ink-900">{formatPaise(estimatedTotal)}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-500">
                  This is an estimate from published prices. The laboratory verifies availability
                  and the final amount when it confirms the booking.
                </p>
              </section>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-4">
                <Button
                  variant="ghost"
                  onClick={() => setStep(1)}
                  disabled={createBooking.isPending}
                >
                  Back
                </Button>
                <div className="flex flex-col items-end gap-2">
                  <Button onClick={() => void submit()} isLoading={createBooking.isPending}>
                    Send booking request
                  </Button>
                  <span className="flex items-center gap-1.5 text-xs text-ink-500">
                    <Clock className="size-3.5" aria-hidden="true" />
                    The laboratory can confirm or reject this request.
                  </span>
                </div>
              </div>
            </>
          ) : null}
        </div>

        <ButtonLink to="/bookings" variant="ghost" size="sm" className="w-fit">
          View my booking requests
        </ButtonLink>
      </div>
    </div>
  );
}
