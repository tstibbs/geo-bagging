import {setTimeout} from 'node:timers/promises'

import {test, expect} from '@playwright/test'

const startUrl = '?startPosition=52.926310,-0.572129&startZoom=12'
const maxMapPixelsDiff = 1000 // number of pixels that are allowed to be different when viewing the map, to account for OSM render changes. Ignored when masking the map. Screenshots not including the map tiles must be pixel identical.
const initialMouseLocation = 'SK 88852 39660'

test.use({
	viewport: {
		height: 600,
		width: 1024
	}
})

test('sidebar', async ({page}) => {
	await start(page)
	await page.getByRole('tab', {name: 'Layers'}).click()
	await expectMaskedScreenshot(page, 'layers-open.png', initialMouseLocation)
	await page.getByRole('tab', {name: 'Settings'}).click()
	await expectMaskedScreenshot(page, 'settings-open.png', initialMouseLocation)
	await page.getByRole('tab', {name: 'Constraints'}).click()
	await expectMaskedScreenshot(page, 'constraints-open.png', initialMouseLocation)
	await page.getByRole('tab', {name: 'Visits'}).click()
	await expectMaskedScreenshot(page, 'visits-open.png', initialMouseLocation)
	await page.getByRole('tab', {name: 'External Files'}).click()
	await expectMaskedScreenshot(page, 'external-files-open.png', initialMouseLocation)
	await page.getByRole('tab', {name: 'Attribution'}).click()
	await expectMaskedScreenshot(page, 'attribution-open.png', initialMouseLocation)
	//clicking again should close it
	await page.getByRole('tab', {name: 'Attribution'}).click()
	await expectMaskedScreenshot(page, 'start.png', initialMouseLocation)
})

test('search', async ({page}) => {
	await start(page)
	await page.getByRole('link', {name: 'Enter address'}).click()
	await page.getByRole('combobox', {name: 'Enter address'}).fill('bath')
	await page.getByRole('combobox', {name: 'Enter address'}).press('Enter')
	const searchedMouseLocation = 'ST 70975 65923'
	await expectMaskedScreenshot(page, 'bath-open.png', searchedMouseLocation)
	await expectUnmaskedScreenshot(page, 'bath-open.unmasked.png', searchedMouseLocation)
	//first click hides the marker
	await page.getByRole('button', {name: 'Clear search'}).click()
	//second click clears the input box
	await page.getByRole('button', {name: 'Clear search'}).click()
	await expectMaskedScreenshot(page, 'bath-closed.png', searchedMouseLocation)
	await expectUnmaskedScreenshot(page, 'bath-closed.unmasked.png', searchedMouseLocation)
})

test('zoom', async ({page}) => {
	await start(page)
	await expectUnmaskedScreenshot(page, 'start.unmasked.png', initialMouseLocation)
	await page.getByRole('button', {name: 'Zoom in'}).click()
	await expectUnmaskedScreenshot(page, 'zoom-1.unmasked.png', initialMouseLocation)
	await page.getByRole('button', {name: 'Zoom in'}).click()
	await expectUnmaskedScreenshot(page, 'zoom-2.unmasked.png', initialMouseLocation)
	await page.getByRole('button', {name: 'Zoom out'}).click()
	await expectUnmaskedScreenshot(page, 'zoom-1.unmasked.png', initialMouseLocation)
	await page.getByRole('button', {name: 'Zoom out'}).click()
	await expectUnmaskedScreenshot(page, 'start.unmasked.png', initialMouseLocation)
})

async function start(page) {
	await page.goto(startUrl)
	await expectMaskedScreenshot(page, 'start.png', initialMouseLocation)
}

const mouseX = 200
const mouseY = 200

// async function jiggleMouse(page, mouseLocation) {
// 	await page.mouse.move(mouseX + 50, mouseY + 50)
// 	await setTimeout(100)
// 	await page.mouse.move(mouseX, mouseY)
// 	await waitForLeafletSettled(page)
// 	//wait until display has updated, to ensure future screenshots are correct
// 	await expect(page.locator('div.leaflet-control-mouseposition')).toHaveText(mouseLocation);
// }

async function expectMaskedScreenshot(page, name, mouseLocation, options = {}) {
	await waitForLeafletSettled(page, mouseLocation)
	const styleTag = await page.addStyleTag({
		//hiding mouseposition until we can fix the flakyness
		content: '.leaflet-tile { visibility: hidden !important; }'
	})

	try {
		await expect(page).toHaveScreenshot(name, options)
	} finally {
		await styleTag.evaluate(el => el.remove())
	}
}

async function expectUnmaskedScreenshot(page, name, mouseLocation, options = {}) {
	// const styleTag = await page.addStyleTag({
	// 	//hiding mouseposition until we can fix the flakyness
	// 	content: '.leaflet-control-mouseposition { visibility: hidden !important; }'
	// })

	try {
		await waitForLeafletSettled(page, mouseLocation)
		await expect(page).toHaveScreenshot(name, {
			maxDiffPixels: maxMapPixelsDiff,
			...options
		})
	} finally {
		// await styleTag.evaluate(el => el.remove())
	}
}

async function waitForLeafletSettled(page, mouseLocation) {
	//button clicks result in a mouse move, so we have to wait for the mouse display to be updated
	//however it's hard to know when it's updated, without looking at the text
	//but maintaining the expected location text for every click would be annoying
	//so instead we move the mouse back to a known point, so we can wait until the text shows that point
	await page.mouse.move(mouseX + 50, mouseY + 50)
	await setTimeout(100)
	await page.mouse.move(mouseX, mouseY)
	await setTimeout(1000)
	await page.waitForFunction(() => {
		const container = document.querySelector('.leaflet-container')
		const pane = document.querySelector('.leaflet-map-pane')
		if (!container || !pane) return false

		const isAnimating = container.classList.contains('leaflet-zoom-anim') || pane.classList.contains('leaflet-pan-anim')

		if (isAnimating) return false

		const tiles = Array.from(document.querySelectorAll('.leaflet-tile'))
		return tiles.every(tile => tile.classList.contains('leaflet-tile-loaded'))
	})
	//wait until display has updated, to ensure future screenshots are correct
	await expect(page.locator('div.leaflet-control-mouseposition')).toHaveText(mouseLocation)
}
