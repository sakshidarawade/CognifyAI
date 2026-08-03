import TextRecognition from '@react-native-ml-kit/text-recognition';

export const extractTextFromImage = async (imageUri) => {
  try {

    console.log('OCR Processing started');
    console.log('Image URI:', imageUri);


    const result = await TextRecognition.recognize(imageUri);

    console.log('OCR raw result:');
    console.log(JSON.stringify(result, null, 2));

    if (!result) {
      console.log('OCR returned null');
      return '';
    }

    if (!result.text) {
      console.log('No text detected');
      return '';
    }


    console.log('OCR Text extracted');
    console.log(result.text);


    return result.text;
  } catch (error) {

    console.log('OCR error');
    console.log(error);


    return '';
  }
};

export default extractTextFromImage;