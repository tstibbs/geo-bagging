import {dirname, basename, join} from 'node:path'
import {rename, unlink, stat, writeFile} from 'node:fs/promises'
import puppeteer from 'puppeteer'
import {_downloadMultiple} from './downloader.js'

const USER_AGENT = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36`

let browser = null
let page = null
let downloadDirectory = null

async function launchBrowser(destinationDirectory) {
	if (!browser) {
		downloadDirectory = destinationDirectory
		browser = await puppeteer.launch({
			headless: true,
			args: ['--no-sandbox', '--disable-setuid-sandbox']
		})
		await browser.defaultBrowserContext().setDownloadBehavior({
			policy: 'allow',
			downloadPath: downloadDirectory
		})
		page = await browser.newPage()
		await page.setUserAgent(USER_AGENT)
		await page.setJavaScriptEnabled(false)
	}
}

async function closeBrowser() {
	if (browser) {
		await browser.close()
		browser = null
		page = null
		downloadDirectory = null
	}
}

async function waitForDownload(downloadPath, timeoutMs = 60000) {
	const started = Date.now()
	let previousSize = -1

	while (Date.now() - started < timeoutMs) {
		try {
			const file = await stat(downloadPath)
			if (file.size > 0 && file.size === previousSize) {
				return
			}
			previousSize = file.size
		} catch (error) {
			if (error.code !== 'ENOENT') throw error
		}
		await new Promise(resolve => setTimeout(resolve, 250))
	}
	throw new Error(`Timed out waiting for download: ${downloadPath}`)
}

export async function fetchHtml(sourceUrl, destination) {
	await launchBrowser(dirname(destination))
	const downloadedName = basename(new URL(sourceUrl).pathname)
	const browserDownloadPath = join(downloadDirectory, downloadedName)

	try {
		await unlink(browserDownloadPath)
	} catch (error) {
		if (error.code !== 'ENOENT') throw error
	}

	let response = null
	try {
		response = await page.goto(sourceUrl, {waitUntil: 'domcontentloaded', timeout: 60000})
	} catch (error) {
		// Direct browser downloads often abort the navigation, while Chrome continues the download.
	}

	if (response) {
		const headers = response.headers()
		const contentType = headers['content-type']?.toLowerCase() || ''
		const contentDisposition = headers['content-disposition']?.toLowerCase() || ''
		const isBrowserDownload =
			contentDisposition.includes('attachment') ||
			contentType.includes('application/zip') ||
			contentType.includes('application/x-zip')

		if (isBrowserDownload) {
			await waitForDownload(browserDownloadPath)
			if (browserDownloadPath !== destination) {
				await rename(browserDownloadPath, destination)
			}
			return
		}

		if (!response.ok()) {
			throw new Error(`${response.status()} returned by ${sourceUrl}`)
		}
		await writeFile(destination, await response.buffer())
		return
	}

	await waitForDownload(browserDownloadPath)
	if (browserDownloadPath !== destination) {
		await rename(browserDownloadPath, destination)
	}
}

export async function download(bundleName, urls) {
	try {
		return await _downloadMultiple(bundleName, urls, fetchHtml)
	} finally {
		await closeBrowser()
	}
}
