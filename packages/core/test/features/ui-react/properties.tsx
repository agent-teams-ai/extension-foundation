// Type probes: every property of the 13 standard components takes a right value and refuses a wrong one.
import type { Prepared } from "../../../src/features/contract/index.ts"
import {
  Action, Card, Field, Form, Image, List, Place, type PlacePoint, Row, Section, Stack, Status, Table, Tabs, Text,
} from "../../../src/features/ui-react/index.ts"

declare const prepared: Prepared
const noop = () => {}
const text = (_value: string) => {}

export const right = [
  <Stack gap="small" padding={8} align="stretch" justify="between" grow wrap background="panel" border="#000" radius="none" minWidth={1} maxWidth={2}>x</Stack>,
  <Row gap={4} padding="large" align="start" justify="end" grow={false} wrap={false} background={{ light: "#fff", dark: "#000" }} border="rgb(0,0,0)" radius={16} minWidth={0} maxWidth={9}>x</Row>,
  <Text size="large" weight="strong" color="hsl(0 0% 0%)" align="center" lines={2}>x</Text>,
  <Action label="Save" onPress={noop} icon="check" iconOnly busy disabled tone="danger" size="small" look={{ background: "accent", color: "onAccent", border: "rgba(0,0,0,0.5)", radius: "medium" }} />,
  <Action label="Run" run={prepared} />,
  <Field label="a" type="text" value="x" onChange={text} hint="h" error="e" placeholder="p" disabled size="medium" />,
  <Field label="a" type="long-text" value="x" onChange={(value) => value.trim()} />,
  <Field label="a" type="number" value={undefined} onChange={(value) => value?.toFixed()} />,
  <Field label="a" type="date" value="2026-01-31" onChange={text} />,
  <Field label="a" type="switch" value={true} onChange={(value) => !value} />,
  <Field label="a" type="choice" value="x" options={[{ value: "x", label: "X" }]} onChange={text} />,
  <Field label="a" type="text" value="x" readOnly />,
  <List label="l" empty="none" onMore={noop}>x</List>,
  <Section title="t" hint="h">x</Section>,
  <Card title="t" onPress={noop}>x</Card>,
  <Form submitLabel="Send" onSubmit={noop} busy error="e">x</Form>,
  <Tabs items={[{ id: "a", label: "A" }]} value="a" onChange={text}>x</Tabs>,
  <Table label="l" columns={[{ id: "c", label: "C", align: "end" }]} rows={[{ id: "r", cells: { c: 1, d: "x" } }]}
    sort={{ column: "c", direction: "desc" }} onSort={(sort) => sort.column} onRowPress={text} onMore={noop} empty="none" />,
  <Image source="a.png" label="l" width={1} height={2} />,
  <Status label="l" tone="success" progress={0.5} />,
]

export const wrong = [
  // @ts-expect-error gap
  <Stack gap="huge" />,
  // @ts-expect-error padding
  <Stack padding="1px" />,
  // @ts-expect-error align
  <Stack align="between" />,
  // @ts-expect-error justify
  <Stack justify="stretch" />,
  // @ts-expect-error grow
  <Stack grow="yes" />,
  // @ts-expect-error wrap
  <Row wrap={1} />,
  // @ts-expect-error background
  <Row background="blue" />,
  // @ts-expect-error border
  <Row border={true} />,
  // @ts-expect-error radius
  <Row radius="round" />,
  // @ts-expect-error minWidth
  <Row minWidth="1" />,
  // @ts-expect-error maxWidth
  <Row maxWidth="1" />,
  // @ts-expect-error size
  <Text size="huge" />,
  // @ts-expect-error weight
  <Text weight="bold" />,
  // @ts-expect-error unknown color name
  <Text color="acent" />,
  // @ts-expect-error a CSS color name is not an own color
  <Text color="red" />,
  // @ts-expect-error a pair takes own colors only
  <Stack background={{ light: "accent", dark: "#000" }} />,
  // @ts-expect-error text align
  <Text align="stretch" />,
  // @ts-expect-error lines
  <Text lines="2" />,
  // @ts-expect-error label is required
  <Action onPress={noop} />,
  // @ts-expect-error onPress and run together
  <Action label="x" onPress={noop} run={prepared} />,
  // @ts-expect-error neither onPress nor run
  <Action label="x" />,
  // @ts-expect-error onPress is a function
  <Action label="x" onPress="go" />,
  // @ts-expect-error run is a prepared call
  <Action label="x" run="go" />,
  // @ts-expect-error icon outside the set
  <Action label="x" onPress={noop} icon="rocket" />,
  // @ts-expect-error iconOnly
  <Action label="x" onPress={noop} iconOnly="yes" />,
  // @ts-expect-error busy
  <Action label="x" onPress={noop} busy="yes" />,
  // @ts-expect-error disabled
  <Action label="x" onPress={noop} disabled="yes" />,
  // @ts-expect-error action tone
  <Action label="x" onPress={noop} tone="success" />,
  // @ts-expect-error action size
  <Action label="x" onPress={noop} size={1} />,
  // @ts-expect-error look has no other fields
  <Action label="x" onPress={noop} look={{ shadow: "none" }} />,
  // @ts-expect-error field label is required
  <Field type="text" value="" onChange={text} />,
  // @ts-expect-error field type
  <Field label="a" type="color" value="" onChange={text} />,
  // @ts-expect-error text value
  <Field label="a" type="text" value={1} onChange={text} />,
  // @ts-expect-error number value
  <Field label="a" type="number" value="1" onChange={noop} />,
  // @ts-expect-error switch value
  <Field label="a" type="switch" value="on" onChange={noop} />,
  // @ts-expect-error choice needs options
  <Field label="a" type="choice" value="x" onChange={text} />,
  // @ts-expect-error only choice takes options
  <Field label="a" type="text" value="x" options={[]} onChange={text} />,
  // @ts-expect-error onChange or readOnly
  <Field label="a" type="text" value="x" />,
  // @ts-expect-error readOnly without onChange
  <Field label="a" type="text" value="x" readOnly onChange={text} />,
  // @ts-expect-error hint
  <Field label="a" type="text" value="x" onChange={text} hint={1} />,
  // @ts-expect-error error
  <Field label="a" type="text" value="x" onChange={text} error={true} />,
  // @ts-expect-error placeholder
  <Field label="a" type="text" value="x" onChange={text} placeholder={1} />,
  // @ts-expect-error field disabled
  <Field label="a" type="text" value="x" onChange={text} disabled="yes" />,
  // @ts-expect-error field size
  <Field label="a" type="text" value="x" onChange={text} size="tiny" />,
  // @ts-expect-error list label is required
  <List />,
  // @ts-expect-error empty
  <List label="l" empty={1} />,
  // @ts-expect-error onMore
  <List label="l" onMore="more" />,
  // @ts-expect-error section title is required
  <Section />,
  // @ts-expect-error section hint
  <Section title="t" hint={1} />,
  // @ts-expect-error card title is required
  <Card />,
  // @ts-expect-error card onPress
  <Card title="t" onPress="x" />,
  // @ts-expect-error submitLabel is required
  <Form onSubmit={noop} />,
  // @ts-expect-error onSubmit is required
  <Form submitLabel="s" />,
  // @ts-expect-error form busy
  <Form submitLabel="s" onSubmit={noop} busy="x" />,
  // @ts-expect-error form error
  <Form submitLabel="s" onSubmit={noop} error={1} />,
  // @ts-expect-error tab item label
  <Tabs items={[{ id: "a" }]} value="a" onChange={text} />,
  // @ts-expect-error tabs value
  <Tabs items={[]} value={1} onChange={text} />,
  // @ts-expect-error tabs onChange is required
  <Tabs items={[]} value="a" />,
  // @ts-expect-error table label is required
  <Table columns={[]} rows={[]} />,
  // @ts-expect-error column align
  <Table label="l" columns={[{ id: "c", label: "C", align: "stretch" }]} rows={[]} />,
  // @ts-expect-error cell value
  <Table label="l" columns={[]} rows={[{ id: "r", cells: { c: true } }]} />,
  // @ts-expect-error sort direction
  <Table label="l" columns={[]} rows={[]} sort={{ column: "c", direction: "up" }} />,
  // @ts-expect-error onSort
  <Table label="l" columns={[]} rows={[]} onSort="s" />,
  // @ts-expect-error onRowPress
  <Table label="l" columns={[]} rows={[]} onRowPress="s" />,
  // @ts-expect-error table onMore
  <Table label="l" columns={[]} rows={[]} onMore="s" />,
  // @ts-expect-error table empty
  <Table label="l" columns={[]} rows={[]} empty={1} />,
  // @ts-expect-error image source
  <Image source={1} label="l" />,
  // @ts-expect-error image label is required
  <Image source="a" />,
  // @ts-expect-error width
  <Image source="a" label="l" width="1" />,
  // @ts-expect-error height
  <Image source="a" label="l" height="1" />,
  // @ts-expect-error status label is required
  <Status />,
  // @ts-expect-error status tone
  <Status label="l" tone="primary" />,
  // @ts-expect-error progress
  <Status label="l" progress="half" />,
]

export const noStyling = [
  // @ts-expect-error no className
  <Stack className="x" />,
  // @ts-expect-error no style
  <Stack style={{}} />,
  // @ts-expect-error no ref
  <Stack ref={null} />,
  // @ts-expect-error no className
  <Row className="x" />,
  // @ts-expect-error no style
  <Row style={{}} />,
  // @ts-expect-error no ref
  <Row ref={null} />,
  // @ts-expect-error no className
  <Text className="x" />,
  // @ts-expect-error no style
  <Text style={{}} />,
  // @ts-expect-error no ref
  <Text ref={null} />,
  // @ts-expect-error no className
  <Action label="x" onPress={noop} className="x" />,
  // @ts-expect-error no style
  <Action label="x" onPress={noop} style={{}} />,
  // @ts-expect-error no ref
  <Action label="x" onPress={noop} ref={null} />,
  // @ts-expect-error no className
  <Field label="a" type="text" value="" readOnly className="x" />,
  // @ts-expect-error no style
  <Field label="a" type="text" value="" readOnly style={{}} />,
  // @ts-expect-error no ref
  <Field label="a" type="text" value="" readOnly ref={null} />,
  // @ts-expect-error no className
  <List label="l" className="x" />,
  // @ts-expect-error no style
  <List label="l" style={{}} />,
  // @ts-expect-error no ref
  <List label="l" ref={null} />,
  // @ts-expect-error no className
  <Section title="t" className="x" />,
  // @ts-expect-error no style
  <Section title="t" style={{}} />,
  // @ts-expect-error no ref
  <Section title="t" ref={null} />,
  // @ts-expect-error no className
  <Card title="t" className="x" />,
  // @ts-expect-error no style
  <Card title="t" style={{}} />,
  // @ts-expect-error no ref
  <Card title="t" ref={null} />,
  // @ts-expect-error no className
  <Form submitLabel="s" onSubmit={noop} className="x" />,
  // @ts-expect-error no style
  <Form submitLabel="s" onSubmit={noop} style={{}} />,
  // @ts-expect-error no ref
  <Form submitLabel="s" onSubmit={noop} ref={null} />,
  // @ts-expect-error no className
  <Tabs items={[]} value="" onChange={text} className="x" />,
  // @ts-expect-error no style
  <Tabs items={[]} value="" onChange={text} style={{}} />,
  // @ts-expect-error no ref
  <Tabs items={[]} value="" onChange={text} ref={null} />,
  // @ts-expect-error no className
  <Table label="l" columns={[]} rows={[]} className="x" />,
  // @ts-expect-error no style
  <Table label="l" columns={[]} rows={[]} style={{}} />,
  // @ts-expect-error no ref
  <Table label="l" columns={[]} rows={[]} ref={null} />,
  // @ts-expect-error no className
  <Image source="a" label="l" className="x" />,
  // @ts-expect-error no style
  <Image source="a" label="l" style={{}} />,
  // @ts-expect-error no ref
  <Image source="a" label="l" ref={null} />,
  // @ts-expect-error no className
  <Status label="l" className="x" />,
  // @ts-expect-error no style
  <Status label="l" style={{}} />,
  // @ts-expect-error no ref
  <Status label="l" ref={null} />,
]

declare const point: PlacePoint<{ id: string }>
declare const wider: { id: string | number }
export const places = [
  <Place point={point} input={{ id: "1" }} />,
  // @ts-expect-error the input comes from the point, undefined is not it
  <Place point={point} input={undefined} />,
  // @ts-expect-error a wider input does not widen the point
  <Place point={point} input={wider} />,
]
