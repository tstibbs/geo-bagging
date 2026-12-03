import {ifCmd} from '@tstibbs/cloud-core-utils'
import {download as downloadFiles} from './download-with-puppeteer.js'

async function download() {
	return await downloadFiles('hills', {
		'https://www.hill-bagging.co.uk/dobih-downloads/hillcsv.zip': 'hillcsv.zip'
	})
}

await ifCmd(import.meta, download)

export default download
